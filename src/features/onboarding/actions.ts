"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { toUserMessage } from "@/lib/errors";
import { z } from "zod";
import { todayIn, weekdayOf } from "@/lib/dates";
import { sameExerciseName } from "@/lib/exercise-name";
import { requireUser } from "@/lib/supabase/server";
import { getProfile } from "@/services/profile";

const exerciseSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    targetSets: z.number().int().min(1).max(20),
    repMin: z.number().int().min(1).max(100),
    repMax: z.number().int().min(1).max(100),
  })
  .refine((e) => e.repMax >= e.repMin);

const todaySchema = z.object({
  exercises: z.array(exerciseSchema).min(1, "Pick at least one exercise.").max(30, "A day can have up to 30 exercises."),
});

export type TodayRoutineInput = z.input<typeof todaySchema>;

/**
 * First-login setup: creates the exercises picked for today (reusing any the
 * user already has with the same name) and adds them, in order, to today's
 * weekday (in the user's timezone) in the routine. Only for an empty week, so it can't run twice.
 */
export async function createTodayRoutine(input: TodayRoutineInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = todaySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check your exercises and try again." };
  const { exercises } = parsed.data;

  try {
    const { supabase } = await requireUser();
    const [profile, items, library] = await Promise.all([
      getProfile(),
      supabase.from("routine_items").select("id", { head: true, count: "exact" }),
      supabase.from("exercises").select("id, name"),
    ]);
    if (items.error) throw new Error(items.error.message);
    if (library.error) throw new Error(library.error.message);
    const weekday = weekdayOf(todayIn(profile.timezone));
    if ((items.count ?? 0) > 0) return { ok: false, error: "Your week is already set up — edit it on the Routine page." };

    // One exercise per name: reuse existing ones, create the rest once.
    const ids = new Map<string, string>();
    const findId = (name: string) => [...ids.entries()].find(([n]) => sameExerciseName(n, name))?.[1];
    for (const e of library.data) ids.set(e.name, e.id);
    const toCreate: z.infer<typeof exerciseSchema>[] = [];
    for (const e of exercises) {
      if (!findId(e.name) && !toCreate.some((c) => sameExerciseName(c.name, e.name))) toCreate.push(e);
    }
    const created: string[] = [];
    if (toCreate.length) {
      const { data, error } = await supabase
        .from("exercises")
        .insert(toCreate.map((e) => ({ name: e.name, target_sets: e.targetSets, rep_min: e.repMin, rep_max: e.repMax })))
        .select("id, name");
      if (error) throw new Error(error.message);
      for (const e of data) {
        ids.set(e.name, e.id);
        created.push(e.id);
      }
    }

    const seen = new Set<string>();
    const rows = exercises.flatMap((e) => {
      const id = findId(e.name);
      if (!id || seen.has(id)) return [];
      seen.add(id);
      return [{ weekday, exercise_id: id, position: seen.size - 1 }];
    });
    const { error } = await supabase.from("routine_items").insert(rows);
    if (error) {
      // Don't leave the exercises behind (e.g. the same setup saved twice at once).
      if (created.length) await supabase.from("exercises").delete().in("id", created);
      if (error.code === "23505") return { ok: false, error: "Your week is already set up — edit it on the Routine page." };
      throw new Error(error.message);
    }
  } catch (e) {
    unstable_rethrow(e); // an expired session redirects to /login
    return { ok: false, error: toUserMessage(e, "Couldn't save your workout. Try again.") };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
