"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { finishWorkoutSchema, saveLogSchema, weightDraftSchema, type SaveLogInput, type WeightDraftInput } from "@/schemas/workout";

export type ActionResult = { ok: true } | { ok: false; error: string };

/**
 * Saves the weight for one exercise on one day, and whether it was done.
 * Called when a row is ticked/unticked. One database call (log_exercise),
 * which also creates the day's workout and refuses future dates.
 */
export async function saveExerciseLog(input: SaveLogInput): Promise<ActionResult> {
  const parsed = saveLogSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { date, exerciseId, weightKg, done } = parsed.data;

  try {
    const { supabase } = await requireUser();
    const { error } = await supabase.rpc("log_exercise", { p_date: date, p_exercise_id: exerciseId, p_weight_kg: weightKg, p_done: done });
    if (error) throw new Error(error.message);
  } catch (e) {
    unstable_rethrow(e); // an expired session redirects to /login
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't save. Try again." };
  }

  // Ticking changes the streak, PRs and charts — but not the routine or body pages.
  revalidateStats();
  return { ok: true };
}

/** Saves only the weight (never `done`), without refreshing other pages. Used while typing. */
export async function saveWeightDraft(input: WeightDraftInput): Promise<ActionResult> {
  const parsed = weightDraftSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { date, exerciseId, weightKg } = parsed.data;
  try {
    const { supabase } = await requireUser();
    // Writes only the weight, so a tick saved at the same moment is never overwritten.
    const { error } = await supabase.rpc("save_weight_draft", { p_date: date, p_exercise_id: exerciseId, p_weight_kg: weightKg });
    if (error) throw new Error(error.message);
    return { ok: true };
  } catch (e) {
    unstable_rethrow(e); // an expired session redirects to /login
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't save. Try again." };
  }
}

/** Pages that show workout stats. */
function revalidateStats() {
  revalidatePath("/");
  revalidatePath("/streak");
  revalidatePath("/progress");
}

export async function finishWorkout(input: { date: string; title: string | null }): Promise<ActionResult> {
  const parsed = finishWorkoutSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid input" };
  try {
    const { supabase } = await requireUser();
    // workout_for creates the day's workout if needed and refuses future dates.
    const { data: workoutId, error: wErr } = await supabase.rpc("workout_for", { p_date: parsed.data.date });
    if (wErr) throw new Error(wErr.message);
    const { error } = await supabase
      .from("workouts")
      .update({ completed_at: new Date().toISOString(), title: parsed.data.title })
      .eq("id", workoutId);
    if (error) throw new Error(error.message);
  } catch (e) {
    unstable_rethrow(e); // an expired session redirects to /login
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't save. Try again." };
  }
  revalidateStats();
  return { ok: true };
}
