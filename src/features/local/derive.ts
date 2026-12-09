/**
 * Everything the screens show, worked out on the phone from the stored
 * Replica (plus changes not yet sent), so it's right offline and right away.
 * Pure functions: the same rules as the database's dashboard_stats,
 * lift_points and trained_dates (supabase/migrations), unit-tested in
 * __tests__/derive.test.ts.
 */
import { bodyWeightStats } from "@/lib/body-weight";
import { addDays, formatShort, startOfWeek, WEEKDAY_SHORT, weekdayOf } from "@/lib/dates";
import { formatTarget } from "@/lib/format";
import { computeStreak, statusRange, type StreakInput } from "@/lib/streak";
import type { DateString, DayStatus, Exercise, RoutineDay, Weekday } from "@/types/domain";
import type { Log, LoggedSet, Replica, RoutineDayWithItems, SessionPoint, SetRow, TodayExercise, Workout } from "./types";

/* ------------------------------------------------------------------ basics */

/** All 7 weekdays with their exercises in order. Days without exercises are rest days. */
export function routineDays(r: Replica): RoutineDayWithItems[] {
  const byId = new Map(r.exercises.map((e) => [e.id, e]));
  return r.routine.map((d) => {
    const items = d.items.flatMap((i) => {
      const exercise = byId.get(i.exerciseId);
      return exercise ? [{ itemId: i.itemId, exercise }] : [];
    });
    return { weekday: d.weekday, title: d.title, items, exercises: items.map((i) => i.exercise) };
  });
}

export function restWeekdays(routine: readonly RoutineDay[]): Set<Weekday> {
  return new Set(routine.filter((d) => d.exercises.length === 0).map((d) => d.weekday));
}

/** Display name for a routine day: its title, or "Rest" / "Workout". */
export function dayLabel(day: RoutineDay): string {
  if (day.exercises.length === 0) return "Rest";
  return day.title?.trim() || "Workout";
}

export function workoutOn(r: Replica, date: DateString): Workout | undefined {
  return r.workouts.find((w) => w.date === date);
}

/** Days trained: an exercise ticked off, or the workout marked finished. */
export function trainedDates(r: Replica): Set<DateString> {
  return new Set(r.workouts.filter((w) => w.completedAt !== null || w.logs.some((l) => l.done)).map((w) => w.date));
}

/** Summary of a log's sets, as save_exercise_sets stores it: the heaviest completed set (or heaviest entered, if none done). */
export function summarize(exerciseId: string, sets: LoggedSet[]): Log {
  const top = [...sets].sort((a, b) => Number(b.done) - Number(a.done) || b.weightKg - a.weightKg || (b.reps ?? -1) - (a.reps ?? -1))[0];
  const doneCount = sets.filter((s) => s.done).length;
  return {
    exerciseId,
    weightKg: top?.weightKg ?? 0,
    reps: top?.reps ?? null,
    sets: doneCount > 0 ? doneCount : null,
    done: doneCount > 0,
    setList: sets,
  };
}

/** Every completed session per exercise, oldest first, with PR flags (the first ever is a baseline). */
export function liftPoints(r: Replica): Map<string, SessionPoint[]> {
  const out = new Map<string, SessionPoint[]>();
  const best = new Map<string, number>();
  for (const w of [...r.workouts].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    for (const l of w.logs) {
      if (!l.done) continue;
      const prev = best.get(l.exerciseId);
      const list = out.get(l.exerciseId) ?? [];
      list.push({ date: w.date, weightKg: l.weightKg, reps: l.reps, isPr: prev !== undefined && l.weightKg > prev });
      out.set(l.exerciseId, list);
      best.set(l.exerciseId, Math.max(prev ?? -Infinity, l.weightKg));
    }
  }
  return out;
}

/** Exercises completed at least once (that still exist): most sessions first. */
export function exerciseStats(r: Replica, points = liftPoints(r)) {
  const ids = new Set(r.exercises.map((e) => e.id));
  return [...points.entries()]
    .filter(([id]) => ids.has(id))
    .map(([exerciseId, list]) => ({ exerciseId, sessions: list.length, bestKg: Math.max(...list.map((p) => p.weightKg)) }))
    .sort((a, b) => b.sessions - a.sessions || (a.exerciseId < b.exerciseId ? -1 : 1));
}

export function streakInput(r: Replica, today: DateString, routine = routineDays(r)): StreakInput {
  return { trainedDates: trainedDates(r), restWeekdays: restWeekdays(routine), startDate: r.profile.startDate, today };
}

/* ------------------------------------------------------------- set rows */

const str = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));

/** A logged exercise's sets as edited on screen. */
function loggedRows(log: Log, targetSets: number): SetRow[] {
  if (log.setList?.length) return log.setList.map((s) => ({ weight: str(s.weightKg), reps: str(s.reps), done: s.done }));
  // Logged before per-set logging: one weight for every set.
  return Array.from({ length: Math.max(1, log.sets ?? targetSets) }, () => ({ weight: str(log.weightKg), reps: str(log.reps), done: log.done }));
}

/** Today's sets: as logged, else copied from last session, else empty rows for the target. */
function initialSets(targetSets: number, today: Log | undefined, last: Log | undefined): SetRow[] {
  if (today) return loggedRows(today, targetSets);
  // A 0 kg set that wasn't done was just left blank last time, so keep it blank
  // (a done 0 kg set is real, e.g. a bodyweight pull-up).
  if (last?.setList?.length) return last.setList.map((s) => ({ weight: s.weightKg === 0 && !s.done ? "" : str(s.weightKg), reps: str(s.reps), done: false }));
  if (last) return Array.from({ length: targetSets }, () => ({ weight: str(last.weightKg), reps: str(last.reps), done: false }));
  return Array.from({ length: targetSets }, () => ({ weight: "", reps: "", done: false }));
}

/* ------------------------------------------------------------ dashboard */

export function dashboard(r: Replica, today: DateString) {
  const routine = routineDays(r);
  const todayWeekday = weekdayOf(today);
  const todayRoutine = routine[todayWeekday]!;
  const todayWorkout = workoutOn(r, today);
  const finished = todayWorkout?.completedAt != null;
  const todayLogs = new Map((todayWorkout?.logs ?? []).map((l) => [l.exerciseId, l]));

  // Most recent log before today per exercise (ticked or not), and best completed weight before today.
  const last = new Map<string, Log>();
  const bestBefore = new Map<string, number>();
  for (const w of [...r.workouts].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    if (w.date >= today) break;
    for (const l of w.logs) {
      last.set(l.exerciseId, l);
      if (l.done) bestBefore.set(l.exerciseId, Math.max(bestBefore.get(l.exerciseId) ?? -Infinity, l.weightKg));
    }
  }

  // ---- today's workout
  const toToday = (list: Exercise[]): TodayExercise[] =>
    list.map((e) => {
      const log = todayLogs.get(e.id);
      const lastKg = last.get(e.id)?.weightKg ?? null;
      const bestKg = bestBefore.get(e.id) ?? null;
      const sets = initialSets(e.targetSets, log, last.get(e.id));
      return {
        id: e.id,
        name: e.name,
        target: formatTarget(e.targetSets, e.repMin, e.repMax),
        repMin: e.repMin,
        repMax: e.repMax,
        lastKg,
        bestKg,
        sets,
        isNewPr: bestKg !== null && sets.some((s) => s.done && Number(s.weight) > bestKg),
      };
    });
  const exercises = toToday(todayRoutine.exercises);

  // ---- rest day: any training day's workout can be done today instead
  const restOptions =
    todayRoutine.exercises.length > 0
      ? []
      : routine
          .filter((d) => d.exercises.length > 0)
          .map((d) => ({ weekday: d.weekday, short: WEEKDAY_SHORT[d.weekday]!, title: dayLabel(d), exercises: toToday(d.exercises) }));
  // Already logged something today: reopen the day that matches it best.
  const restPick =
    todayLogs.size === 0
      ? null
      : (restOptions
          .map((o) => ({ weekday: o.weekday, hits: o.exercises.filter((e) => todayLogs.has(e.id)).length }))
          .sort((a, b) => b.hits - a.hits)
          .find((o) => o.hits > 0)?.weekday ?? null);

  // ---- streak
  const input = streakInput(r, today, routine);
  const streak = computeStreak(input);
  const strip = statusRange(addDays(today, -13), today, input).map((d) => ({
    ...d,
    letter: WEEKDAY_SHORT[weekdayOf(d.date)]!.charAt(0),
    label: `${WEEKDAY_SHORT[weekdayOf(d.date)]} ${formatShort(d.date)}`,
  }));

  // ---- this week
  const monday = startOfWeek(today);
  const week = routine.map((day) => {
    const date = addDays(monday, day.weekday);
    const status: DayStatus =
      date > today ? "future" : input.trainedDates.has(date) ? "trained" : date === today ? "today" : day.exercises.length === 0 ? "rest" : "missed";
    return {
      weekday: day.weekday,
      date,
      short: WEEKDAY_SHORT[day.weekday]!,
      label: dayLabel(day),
      isRest: day.exercises.length === 0,
      isToday: date === today,
      status,
    };
  });

  // ---- progress & PRs
  const points = liftPoints(r);
  const names = new Map(r.exercises.map((e) => [e.id, e.name]));
  const lifts = exerciseStats(r, points)
    .slice(0, 4)
    .map(({ exerciseId: id, bestKg }) => {
      const charted = points
        .get(id)!
        .slice(-12)
        .map((p) => ({ ...p, label: formatShort(p.date) }));
      let bestIndex = 0;
      charted.forEach((p, i) => {
        if (p.weightKg >= charted[bestIndex]!.weightKg) bestIndex = i;
      });
      return { id, name: names.get(id) ?? "Exercise", points: charted, bestIndex, bestKg };
    });

  const records = [...points.entries()]
    .flatMap(([exerciseId, list]) =>
      list.flatMap((p, i) => {
        if (!p.isPr || !names.has(exerciseId)) return [];
        const previousKg = Math.max(...list.slice(0, i).map((x) => x.weightKg));
        return [{ exerciseId, date: p.date, weightKg: p.weightKg, previousKg }];
      }),
    )
    .sort((a, b) => (a.date === b.date ? b.weightKg - a.weightKg : a.date < b.date ? 1 : -1))
    .slice(0, 4)
    .map((p) => ({ ...p, name: names.get(p.exerciseId)!, label: p.date === today ? "Today" : formatShort(p.date) }));

  return {
    profile: { id: r.userId, ...r.profile },
    today,
    todayTitle: dayLabel(todayRoutine),
    hasRoutine: routine.some((d) => d.exercises.length > 0),
    isRestDay: todayRoutine.exercises.length === 0,
    exercises,
    restOptions,
    restPick,
    finished,
    streak,
    strip,
    week,
    lifts,
    records,
    nextWorkout: findNextWorkout(routine, todayWeekday),
    bodyWeight: bodyWeightStats(r.bodyWeights),
  };
}

function findNextWorkout(routine: RoutineDayWithItems[], from: number) {
  for (let i = 1; i <= 7; i++) {
    const day = routine[(from + i) % 7]!;
    if (day.exercises.length > 0) return { short: WEEKDAY_SHORT[day.weekday]!, label: dayLabel(day), count: day.exercises.length };
  }
  return null;
}

export type DashboardData = ReturnType<typeof dashboard>;

/* ------------------------------------------------------------- past day */

/**
 * A past day for editing: what was logged that day, plus the planned exercises
 * that weren't (so a forgotten one can still be added). `from` swaps the plan
 * for another weekday's (a rest day that was trained anyway).
 */
export function pastDay(r: Replica, date: DateString, from?: Weekday) {
  const routine = routineDays(r);
  const byId = new Map(r.exercises.map((e) => [e.id, e]));
  const w = workoutOn(r, date);
  const logs = w?.logs ?? [];
  const logged = new Map(logs.map((l) => [l.exerciseId, l]));
  // Which plan this day followed: the one asked for, else the routine day that
  // shares the most exercises with what was logged, else that weekday's own.
  const own = routine[weekdayOf(date)]!;
  const overlap = (d: RoutineDayWithItems) => d.exercises.filter((e) => logged.has(e.id)).length;
  const best = routine.reduce((a, b) => (overlap(b) > overlap(a) ? b : a), own);
  const day = from !== undefined ? routine[from]! : best;
  // Plan order first, then anything else that was logged.
  const ids = [...new Set([...day.exercises.map((e) => e.id), ...logs.map((l) => l.exerciseId)])];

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
      sets: l ? loggedRows(l, e.targetSets) : Array.from({ length: e.targetSets }, () => ({ weight: "", reps: "", done: false })),
      isNewPr: false,
    };
  });

  return {
    exercises,
    title: w?.title ?? dayLabel(day),
    finished: w?.completedAt != null,
    /** Training days in the routine, for "log a workout" on a day with nothing planned or logged. */
    trainingDays: routine
      .filter((d) => d.exercises.length > 0)
      .map((d) => ({ weekday: d.weekday, short: WEEKDAY_SHORT[d.weekday]!, title: dayLabel(d), count: d.exercises.length })),
  };
}
