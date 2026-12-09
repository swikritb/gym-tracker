"use server";

import { unstable_rethrow } from "next/navigation";
import { toUserMessage, UserError } from "@/lib/errors";
import { requireUser } from "@/lib/supabase/server";
import { finishWorkoutSchema, saveSetsSchema, type SaveSetsInput } from "@/schemas/workout";

export type ActionResult = { ok: true } | { ok: false; error: string };

/**
 * Saves every set of one exercise on one day (weights, reps, ticks) in one
 * database call. Sent by the phone's change queue (src/features/local/store.ts);
 * the screens already show the change, so no page is re-rendered.
 */
export async function saveExerciseSets(input: SaveSetsInput): Promise<ActionResult> {
  const parsed = saveSetsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { date, exerciseId, sets } = parsed.data;
  try {
    const { supabase } = await requireUser();
    const { error } = await supabase.rpc("save_exercise_sets", { p_date: date, p_exercise_id: exerciseId, p_sets: sets });
    // 22023 / P0002: the function's own messages ("That exercise no longer exists.")
    if (error) throw error.code === "22023" || error.code === "P0002" ? new UserError(error.message) : new Error(error.message);
  } catch (e) {
    unstable_rethrow(e); // an expired session redirects to /login
    return { ok: false, error: toUserMessage(e, "Couldn't save. Try again.") };
  }
  return { ok: true };
}

export async function finishWorkout(input: { date: string; title: string | null; at?: string }): Promise<ActionResult> {
  const parsed = finishWorkoutSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid input" };
  try {
    const { supabase } = await requireUser();
    // workout_for creates the day's workout if needed and refuses future dates.
    const { data: workoutId, error: wErr } = await supabase.rpc("workout_for", { p_date: parsed.data.date });
    if (wErr) throw wErr.code === "22023" ? new UserError(wErr.message) : new Error(wErr.message);
    // The time Finish was tapped, if it's sane (not in the future, not before that day began); else now.
    const now = Date.now();
    const tapped = parsed.data.at ? Date.parse(parsed.data.at) : NaN;
    const sane = tapped <= now && tapped >= Date.parse(`${parsed.data.date}T00:00:00Z`) - 14 * 3600_000;
    const completedAt = new Date(sane ? tapped : now).toISOString();
    const { error } = await supabase.from("workouts").update({ completed_at: completedAt, title: parsed.data.title }).eq("id", workoutId);
    if (error) throw new Error(error.message);
  } catch (e) {
    unstable_rethrow(e); // an expired session redirects to /login
    return { ok: false, error: toUserMessage(e, "Couldn't save. Try again.") };
  }
  return { ok: true };
}
