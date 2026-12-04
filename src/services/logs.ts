import "server-only";
import { cache } from "react";
import { requireUser } from "@/lib/supabase/server";
import type { DateString, LogEntry } from "@/types/domain";

const PAGE = 1000; // PostgREST's default max rows per request

/**
 * Every exercise log with its workout date, oldest first.
 * Paged so it keeps working past PostgREST's 1000-row cap
 * (a few years of daily training for one person).
 */
export const getLogs = cache(async (): Promise<LogEntry[]> => {
  const { supabase } = await requireUser();
  const all: LogEntry[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("exercise_logs")
      .select("exercise_id, weight_kg, reps, done, workout:workouts!exercise_logs_workout_fk!inner(workout_date)")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`Could not load workout history: ${error.message}`);
    for (const row of data) {
      if (!row.workout) continue;
      all.push({
        exerciseId: row.exercise_id,
        date: row.workout.workout_date,
        weightKg: Number(row.weight_kg),
        reps: row.reps,
        done: row.done,
      });
    }
    if (data.length < PAGE) break;
  }
  return all.sort((a, b) => a.date.localeCompare(b.date));
});

/** Dates the user trained: any exercise ticked off, or the workout marked finished. */
export const getTrainedDates = cache(async (): Promise<Set<DateString>> => {
  const { supabase } = await requireUser();
  const [logs, finished] = await Promise.all([
    getLogs(),
    supabase.from("workouts").select("workout_date").not("completed_at", "is", null),
  ]);
  if (finished.error) throw new Error(`Could not load workouts: ${finished.error.message}`);
  const dates = new Set<DateString>();
  for (const l of logs) if (l.done) dates.add(l.date);
  for (const w of finished.data) dates.add(w.workout_date);
  return dates;
});

/** Whether the workout on `date` was marked finished. */
export async function isWorkoutFinished(date: DateString): Promise<boolean> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("workouts")
    .select("completed_at")
    .eq("workout_date", date)
    .maybeSingle();
  if (error) throw new Error(`Could not load today's workout: ${error.message}`);
  return Boolean(data?.completed_at);
}
