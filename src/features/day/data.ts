import "server-only";
import { WEEKDAY_SHORT, weekdayOf } from "@/lib/dates";
import { formatTarget } from "@/lib/format";
import { getDayLog, type DayLog } from "@/services/logs";
import { dayLabel, getExercises, getRoutine } from "@/services/routine";
import type { DateString, Weekday } from "@/types/domain";
import type { SetRow, TodayExercise } from "@/features/dashboard/data";

const str = (n: number | null) => (n === null ? "" : String(n));

/** A logged exercise's sets as edited on screen. */
function loggedSets(log: DayLog["logs"][number], targetSets: number): SetRow[] {
  if (log.setList?.length) return log.setList.map((s) => ({ weight: str(s.weightKg), reps: str(s.reps), done: s.done }));
  // Logged before per-set logging: one weight for every set.
  return Array.from({ length: Math.max(1, log.sets ?? targetSets) }, () => ({ weight: str(log.weightKg), reps: str(log.reps), done: log.done }));
}

/**
 * A past day for editing: what was logged that day, plus that weekday's planned
 * exercises that weren't (so a forgotten one can still be added). `from` swaps
 * the plan for another weekday's (a rest day that was trained anyway).
 */
export async function getDayData(date: DateString, from?: Weekday) {
  const [log, routine, library] = await Promise.all([getDayLog(date), getRoutine(), getExercises()]);
  const byId = new Map(library.map((e) => [e.id, e]));
  const logged = new Map(log.logs.map((l) => [l.exerciseId, l]));
  // Which plan this day followed: the one asked for, else the routine day that
  // shares the most exercises with what was logged (a rest day trained anyway),
  // else that weekday's own plan.
  const own = routine[weekdayOf(date)]!;
  const overlap = (d: (typeof routine)[number]) => d.exercises.filter((e) => logged.has(e.id)).length;
  const best = routine.reduce((a, b) => (overlap(b) > overlap(a) ? b : a), own);
  const day = from !== undefined ? routine[from]! : best;
  // Plan order first, then anything else that was logged.
  const ids = [...new Set([...day.exercises.map((e) => e.id), ...log.logs.map((l) => l.exerciseId)])];

  const exercises: TodayExercise[] = ids.flatMap((id) => {
    const e = byId.get(id);
    if (!e) return [];
    const l = logged.get(id);
    return {
      id,
      name: e.name,
      target: formatTarget(e.targetSets, e.repMin, e.repMax),
      repMin: e.repMin,
      repMax: e.repMax,
      // Records are about the day itself here, not a comparison with today.
      lastKg: null,
      bestKg: null,
      sets: l ? loggedSets(l, e.targetSets) : Array.from({ length: e.targetSets }, () => ({ weight: "", reps: "", done: false })),
      isNewPr: false,
    };
  });

  return {
    exercises,
    title: log.title ?? dayLabel(day),
    finished: log.finished,
    /** Training days in the routine, for "log a workout" on a day with nothing planned or logged. */
    trainingDays: routine
      .filter((d) => d.exercises.length > 0)
      .map((d) => ({ weekday: d.weekday, short: WEEKDAY_SHORT[d.weekday]!, title: dayLabel(d), count: d.exercises.length })),
  };
}
