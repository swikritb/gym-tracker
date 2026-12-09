import { createClient } from "@/lib/supabase/server";
import { safeTimezone, toDateStringIn, WEEKDAYS } from "@/lib/dates";
import type { Replica, Workout } from "@/features/local/types";
import { toExercise } from "@/services/mappers";

const PAGE = 1000; // the API's row cap per request

/**
 * GET /api/replica — the signed-in user's whole training data, for the copy
 * the app keeps on the phone (src/features/local). 401 when signed out.
 * Row level security limits every query to the user's own rows.
 */
export async function GET() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return Response.json({ error: "signed-out" }, { status: 401, headers: NO_STORE });
  const email = typeof auth.claims.email === "string" ? auth.claims.email : null;

  try {
    const [profile, exercises, days, items, workouts, bodyWeights] = await Promise.all([
      supabase.from("profiles").select("display_name, timezone, created_at").eq("id", userId).maybeSingle(),
      supabase.from("exercises").select("*").order("name"),
      supabase.from("routine_days").select("weekday, title"),
      supabase.from("routine_items").select("id, weekday, exercise_id").order("position").order("created_at"),
      allPages((from, to) =>
        supabase
          .from("workouts")
          .select("workout_date, title, completed_at, exercise_logs(exercise_id, weight_kg, reps, sets, done, exercise_sets(set_no, weight_kg, reps, done))")
          .order("workout_date")
          .range(from, to),
      ),
      allPages((from, to) => supabase.from("body_weights").select("measured_on, weight_kg").order("measured_on").range(from, to)),
    ]);
    for (const r of [profile, exercises, days, items]) if (r.error) throw new Error(r.error.message);

    const timezone = safeTimezone(profile.data?.timezone);
    const titles = new Map(days.data!.map((d) => [d.weekday, d.title]));
    const replica: Replica = {
      userId,
      profile: {
        displayName: profile.data?.display_name ?? null,
        timezone,
        email,
        startDate: toDateStringIn(profile.data ? new Date(profile.data.created_at) : new Date(), timezone),
      },
      exercises: exercises.data!.map(toExercise),
      routine: WEEKDAYS.map((weekday) => ({
        weekday,
        title: titles.get(weekday) ?? null,
        items: items.data!.filter((i) => i.weekday === weekday).map((i) => ({ itemId: i.id, exerciseId: i.exercise_id })),
      })),
      workouts: workouts.map((w): Workout => ({
        date: w.workout_date,
        title: w.title,
        completedAt: w.completed_at,
        logs: w.exercise_logs.map((l) => ({
          exerciseId: l.exercise_id,
          weightKg: Number(l.weight_kg),
          reps: l.reps,
          sets: l.sets,
          done: l.done,
          setList: l.exercise_sets.length
            ? [...l.exercise_sets].sort((a, b) => a.set_no - b.set_no).map((s) => ({ weightKg: Number(s.weight_kg), reps: s.reps, done: s.done }))
            : null,
        })),
      })),
      bodyWeights: bodyWeights.map((b) => ({ date: b.measured_on, weightKg: Number(b.weight_kg) })),
    };
    return Response.json(replica, { headers: NO_STORE });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "failed" }, { status: 500, headers: NO_STORE });
  }
}

const NO_STORE = { "Cache-Control": "private, no-store" };

/** Every row of a query, past the API's per-request cap. */
async function allPages<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}
