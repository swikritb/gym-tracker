import "server-only";
import { addDays, formatShort, startOfWeek, WEEKDAY_SHORT, weekdayOf } from "@/lib/dates";
import { formatTarget } from "@/lib/format";
import { computeStreak, statusRange, type StreakInput } from "@/lib/streak";
import { bodyWeightStats } from "@/lib/body-weight";
import { getBodyWeights } from "@/services/body-weight";
import { getDashboardStats } from "@/services/logs";
import { getProfile } from "@/services/profile";
import { dayLabel, getExercises, getRoutine, restWeekdays } from "@/services/routine";
import type { DateString, DayStatus } from "@/types/domain";

export type TodayExercise = {
  id: string;
  name: string;
  target: string;
  lastKg: number | null;
  bestKg: number | null;
  /** Weight shown in the input: today's entry, else last time's. */
  weight: string;
  done: boolean;
  isNewPr: boolean;
};

export type LiftSeries = {
  id: string;
  name: string;
  /** The last 12 sessions, for the chart. */
  points: { date: DateString; label: string; weightKg: number; reps: number | null; isPr: boolean }[];
  /** Heaviest point within `points` (chart highlight). */
  bestIndex: number;
  /** All-time best, over the whole history — not just the charted sessions. */
  bestKg: number;
};

export async function getDashboardData() {
  // All in parallel; the stats come pre-computed from the database.
  const [profile, routine, stats, library, bodyWeights] = await Promise.all([
    getProfile(),
    getRoutine(),
    getDashboardStats(),
    getExercises(),
    getBodyWeights(),
  ]);
  const { today, trainedDates: trained } = stats;
  const todayWeekday = weekdayOf(today);
  const todayRoutine = routine[todayWeekday]!;
  const finished = todayRoutine.exercises.length > 0 && stats.finishedToday;

  // ---- today's workout
  const todayLogs = new Map(stats.todayLogs.map((l) => [l.exerciseId, l]));
  const exercises: TodayExercise[] = todayRoutine.exercises.map((e) => {
    const log = todayLogs.get(e.id);
    const lastKg = stats.lastBefore.get(e.id) ?? null;
    const bestKg = stats.bestBefore.get(e.id) ?? null;
    const weight = log?.weightKg ?? lastKg;
    return {
      id: e.id,
      name: e.name,
      target: formatTarget(e.targetSets, e.repMin, e.repMax),
      lastKg,
      bestKg,
      weight: weight === null ? "" : String(weight),
      done: log?.done ?? false,
      isNewPr: Boolean(log?.done && bestKg !== null && log.weightKg > bestKg),
    };
  });

  // ---- streak
  const streakInput: StreakInput = {
    trainedDates: trained,
    restWeekdays: restWeekdays(routine),
    startDate: profile.startDate,
    today,
  };
  const streak = computeStreak(streakInput);
  const strip = statusRange(addDays(today, -13), today, streakInput).map((d) => ({
    ...d,
    letter: WEEKDAY_SHORT[weekdayOf(d.date)]!.charAt(0),
    label: `${WEEKDAY_SHORT[weekdayOf(d.date)]} ${formatShort(d.date)}`,
  }));

  // ---- this week
  const monday = startOfWeek(today);
  const week = routine.map((day) => {
    const date = addDays(monday, day.weekday);
    const status: DayStatus = date > today ? "future" : trained.has(date) ? "trained" : date === today ? "today" : day.exercises.length === 0 ? "rest" : "missed";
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
  const names = new Map(library.map((e) => [e.id, e.name]));
  const lifts: LiftSeries[] = stats.lifts
    .map(({ id, bestKg, points: raw }) => {
      const points = raw.map((p) => ({ ...p, label: formatShort(p.date) }));
      let bestIndex = 0;
      points.forEach((p, i) => {
        if (p.weightKg >= points[bestIndex]!.weightKg) bestIndex = i;
      });
      return { id, name: names.get(id) ?? "Exercise", points, bestIndex, bestKg };
    })
    .filter((l) => l.points.length > 0);

  const records = stats.records.map((r) => ({ ...r, name: names.get(r.exerciseId) ?? "Exercise", label: r.date === today ? "Today" : formatShort(r.date) }));

  const nextWorkout = findNextWorkout(routine, todayWeekday);

  return {
    profile,
    today,
    todayTitle: dayLabel(todayRoutine),
    hasRoutine: routine.some((d) => d.exercises.length > 0),
    isRestDay: todayRoutine.exercises.length === 0,
    exercises,
    finished,
    streak,
    strip,
    week,
    lifts,
    records,
    nextWorkout,
    bodyWeight: bodyWeightStats(bodyWeights),
  };
}

function findNextWorkout(routine: Awaited<ReturnType<typeof getRoutine>>, from: number) {
  for (let i = 1; i <= 7; i++) {
    const day = routine[(from + i) % 7]!;
    if (day.exercises.length > 0) return { short: WEEKDAY_SHORT[day.weekday]!, label: dayLabel(day), count: day.exercises.length };
  }
  return null;
}

export type DashboardData = Awaited<ReturnType<typeof getDashboardData>>;
