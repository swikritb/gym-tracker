import "server-only";
import { cache } from "react";
import { requireUser } from "@/lib/supabase/server";
import { WEEKDAYS } from "@/lib/dates";
import type { Exercise, RoutineDay, Weekday } from "@/types/domain";
import { toExercise } from "./mappers";

export type RoutineItem = { itemId: string; position: number; exercise: Exercise };
export type RoutineDayWithItems = RoutineDay & { items: RoutineItem[] };

/** All 7 weekdays with their exercises in order. Days without exercises are rest days. */
export const getRoutine = cache(async (): Promise<RoutineDayWithItems[]> => {
  const { supabase } = await requireUser();
  const [days, items] = await Promise.all([
    supabase.from("routine_days").select("weekday, title"),
    supabase
      .from("routine_items")
      .select("id, weekday, position, created_at, exercise:exercises!routine_items_exercise_fk(*)")
      .order("position")
      .order("created_at"),
  ]);
  if (days.error) throw new Error(`Could not load routine: ${days.error.message}`);
  if (items.error) throw new Error(`Could not load routine: ${items.error.message}`);

  const titles = new Map(days.data.map((d) => [d.weekday, d.title]));
  return WEEKDAYS.map((weekday) => {
    const dayItems = items.data
      .filter((i) => i.weekday === weekday && i.exercise)
      .map((i) => ({ itemId: i.id, position: i.position, exercise: toExercise(i.exercise!) }));
    return {
      weekday,
      title: titles.get(weekday) ?? null,
      items: dayItems,
      exercises: dayItems.map((i) => i.exercise),
    };
  });
});

export function restWeekdays(routine: readonly RoutineDay[]): Set<Weekday> {
  return new Set(routine.filter((d) => d.exercises.length === 0).map((d) => d.weekday));
}

/** Display name for a routine day: its title, or "Rest" / "Workout". */
export function dayLabel(day: RoutineDay): string {
  if (day.exercises.length === 0) return "Rest";
  return day.title?.trim() || "Workout";
}

/** Whole exercise library, alphabetical. */
export const getExercises = cache(async (): Promise<Exercise[]> => {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("exercises").select("*").order("name");
  if (error) throw new Error(`Could not load exercises: ${error.message}`);
  return data.map(toExercise);
});
