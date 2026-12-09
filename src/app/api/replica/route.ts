import { createClient } from "@/lib/supabase/server";
import { safeTimezone, toDateStringIn, WEEKDAYS } from "@/lib/dates";
import type { Replica, Workout } from "@/features/local/types";
import { byExercise } from "@/features/local/merge";
import { toExercise } from "@/services/mappers";

const PAGE = 1000; // the API's row cap per request

/** Logs written up to this long before the cursor are sent again: a save still running when the cursor was taken is never missed. */
const OVERLAP_MS = 10 * 60_000;

/**
 * GET /api/replica[?since=<cursor>] — the signed-in user's training data, for
 * the copy the app keeps on the phone (src/features/local). 401 when signed out.
 * Row level security limits every query to the user's own rows.
 *
 * With `since` (the `cursor` of the phone's last copy), only exercise logs
 * written since then come back (`partial`); the phone merges them in
 * (features/local/merge.ts). Everything else is small and always sent whole.
 * Logs are only ever deleted with their exercise, which the full exercise list shows.
 */
export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return Response.json({ error: "signed-out" }, { status: 401, headers: NO_STORE });
  const email = typeof auth.claims.email === "string" ? auth.claims.email : null;
  const sinceParam = new URL(request.url).searchParams.get("since");
  const sinceMs = sinceParam ? Date.parse(sinceParam) : NaN;
  const since = Number.isFinite(sinceMs) ? new Date(sinceMs - OVERLAP_MS).toISOString() : null;

  try {
    const [profile, exercises, days, items, workouts, logs, bodyWeights] = await Promise.all([
      supabase.from("profiles").select("display_name, timezone, created_at").eq("id", userId).maybeSingle(),
      supabase.from("exercises").select("*").order("name"),
      supabase.from("routine_days").select("weekday, title"),
      supabase.from("routine_items").select("id, weekday, exercise_id").order("position").order("created_at"),
      allPages((from, to) => supabase.from("workouts").select("workout_date, title, completed_at").order("workout_date").range(from, to)),
      // Paged by key, not offset: a log saved mid-fetch moves to the end (and is
      // read twice — de-duplicated below) without making another one skip a page.
      allPagesAfter<{ updated_at: string; id: string }, LogRow>((after) => {
        let q = supabase.from("exercise_logs").select(LOG_COLUMNS);
        if (after) q = q.or(`updated_at.gt."${after.updated_at}",and(updated_at.eq."${after.updated_at}",id.gt.${after.id})`);
        else if (since) q = q.gt("updated_at", since);
        return q.order("updated_at").order("id").limit(PAGE);
      }),
      allPages((from, to) => supabase.from("body_weights").select("measured_on, weight_kg").order("measured_on").range(from, to)),
    ]);
    for (const r of [profile, exercises, days, items]) if (r.error) throw new Error(r.error.message);

    const timezone = safeTimezone(profile.data?.timezone);
    const titles = new Map(days.data!.map((d) => [d.weekday, d.title]));
    const logsByDate = new Map<string, Workout["logs"]>();
    // Logs in write order; a log read twice (saved during this fetch): its last read wins.
    const latest = new Map(logs.map((l) => [l.id, l]));
    // The newest write read, by the database's clock (the app server's may differ).
    // Nothing logged yet: no cursor, so the next fetch is whole (and tiny).
    let cursor: string | null = sinceParam && since ? sinceParam : null;
    for (const l of latest.values()) {
      const date = l.workouts.workout_date;
      const list = logsByDate.get(date) ?? [];
      list.push({
        exerciseId: l.exercise_id,
        weightKg: Number(l.weight_kg),
        reps: l.reps,
        sets: l.sets,
        done: l.done,
        setList: l.exercise_sets.length
          ? [...l.exercise_sets].sort((a, b) => a.set_no - b.set_no).map((s) => ({ weightKg: Number(s.weight_kg), reps: s.reps, done: s.done }))
          : null,
      });
      logsByDate.set(date, list);
      if (!cursor || Date.parse(l.updated_at) > Date.parse(cursor)) cursor = l.updated_at;
    }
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
        logs: byExercise(logsByDate.get(w.workout_date) ?? []),
      })),
      bodyWeights: bodyWeights.map((b) => ({ date: b.measured_on, weightKg: Number(b.weight_kg) })),
      cursor,
      partial: since !== null,
    };
    return Response.json(replica, { headers: NO_STORE });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "failed" }, { status: 500, headers: NO_STORE });
  }
}

const NO_STORE = { "Cache-Control": "private, no-store" };

const LOG_COLUMNS = "id, exercise_id, weight_kg, reps, sets, done, updated_at, workouts!inner(workout_date), exercise_sets(set_no, weight_kg, reps, done)";
type LogRow = {
  id: string;
  exercise_id: string;
  weight_kg: number | string;
  reps: number | null;
  sets: number | null;
  done: boolean;
  updated_at: string;
  workouts: { workout_date: string };
  exercise_sets: { set_no: number; weight_kg: number | string; reps: number | null; done: boolean }[];
};

/** Every row of a query paged by key: each page starts after the last row of the one before. */
async function allPagesAfter<K, T extends K>(
  query: (after: K | null) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let after: K | null = null; ;) {
    const { data, error } = await query(after);
    if (error) throw new Error(error.message);
    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < PAGE) return rows;
    after = page[page.length - 1]!;
  }
}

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
