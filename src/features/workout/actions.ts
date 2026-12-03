"use server";

import { revalidatePath } from "next/cache";
import { requireUser, type ServerClient } from "@/lib/supabase/server";
import { todayIn } from "@/lib/dates";
import { getProfile } from "@/services/profile";
import { finishWorkoutSchema, saveLogSchema, type SaveLogInput } from "@/schemas/workout";

export type ActionResult = { ok: true } | { ok: false; error: string };

async function ensureWorkout(supabase: ServerClient, date: string, title?: string | null) {
  const { data, error } = await supabase
    .from("workouts")
    .upsert({ workout_date: date, ...(title !== undefined ? { title } : {}) }, { onConflict: "user_id,workout_date" })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}

async function assertNotFuture(date: string) {
  const profile = await getProfile();
  if (date > todayIn(profile.timezone)) throw new Error("You can't log a workout in the future.");
}

/**
 * Saves the weight for one exercise on one day, and whether it was done.
 * Called when a row is ticked/unticked and (debounced) when the weight changes.
 */
export async function saveExerciseLog(input: SaveLogInput): Promise<ActionResult> {
  const parsed = saveLogSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { date, exerciseId, weightKg, done } = parsed.data;

  try {
    const { supabase } = await requireUser();
    await assertNotFuture(date);

    const { data: exercise, error: exErr } = await supabase
      .from("exercises")
      .select("target_sets, rep_max")
      .eq("id", exerciseId)
      .maybeSingle();
    if (exErr) throw new Error(exErr.message);
    if (!exercise) return { ok: false, error: "That exercise no longer exists." };

    const workoutId = await ensureWorkout(supabase, date);
    const { error } = await supabase.from("exercise_logs").upsert(
      {
        workout_id: workoutId,
        exercise_id: exerciseId,
        weight_kg: weightKg,
        done,
        sets: exercise.target_sets,
        reps: exercise.rep_max,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "workout_id,exercise_id" },
    );
    if (error) throw new Error(error.message);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't save. Try again." };
  }

  // Ticking changes streaks, PRs and charts on other pages.
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Saves only the weight, without touching other pages (used while typing). */
export async function saveWeightDraft(input: SaveLogInput): Promise<ActionResult> {
  const parsed = saveLogSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { date, exerciseId, weightKg, done } = parsed.data;
  try {
    const { supabase } = await requireUser();
    await assertNotFuture(date);
    const workoutId = await ensureWorkout(supabase, date);
    const { error } = await supabase
      .from("exercise_logs")
      .upsert(
        { workout_id: workoutId, exercise_id: exerciseId, weight_kg: weightKg, done, updated_at: new Date().toISOString() },
        { onConflict: "workout_id,exercise_id" },
      );
    if (error) throw new Error(error.message);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't save. Try again." };
  }
}

export async function finishWorkout(input: { date: string; title: string | null }): Promise<ActionResult> {
  const parsed = finishWorkoutSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid input" };
  try {
    const { supabase } = await requireUser();
    await assertNotFuture(parsed.data.date);
    const workoutId = await ensureWorkout(supabase, parsed.data.date, parsed.data.title);
    const { error } = await supabase
      .from("workouts")
      .update({ completed_at: new Date().toISOString() })
      .eq("id", workoutId);
    if (error) throw new Error(error.message);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't save. Try again." };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
