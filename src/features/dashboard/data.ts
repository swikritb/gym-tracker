import "server-only";
import { addDays, formatShort, startOfWeek, WEEKDAY_SHORT, weekdayOf } from "@/lib/dates";
import { formatTarget } from "@/lib/format";
import { computeStreak, statusRange, type StreakInput } from "@/lib/streak";
import { bodyWeightStats } from "@/lib/body-weight";
import { getBodyWeights } from "@/services/body-weight";
import { getDashboardStats, type DashboardStats } from "@/services/logs";
import { getProfile } from "@/services/profile";
import { dayLabel, getExercises, getRoutine, restWeekdays } from "@/services/routine";
import type { DateString, DayStatus } from "@/types/domain";

/** One set as edited on screen: inputs are strings so half-typed values ("62,") survive. */
export type SetRow = { weight: string; reps: string; done: boolean };

export type TodayExercise = {
  id: string;
  name: string;
  target: string;
  repMin: number;
  repMax: number;
  lastKg: number | null;
  bestKg: number | null;
  /** Today's sets if logged, else pre-filled from last session (or the target). */
  sets: SetRow[];
  isNewPr: boolean;
};

const str = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));

/** Today's sets: as logged, else copied from last session, else empty rows for the target. */
function initialSets(
  targetSets: number,
  today: DashboardStats["todayLogs"][number] | undefined,
  last: DashboardStats["lastSessions"] extends Map<string, infer V> ? V | undefined : never,
): SetRow[] {
  if (today?.setList?.length) return today.setList.map((s) => ({ weight: str(s.weightKg), reps: str(s.reps), done: s.done }));
  // Logged today before per-set logging existed: one weight for every set.
  if (today)
    return Array.from({ length: Math.max(1, today.sets ?? targetSets) }, () => ({ weight: str(today.weightKg), reps: str(today.reps), done: today.done }));
  // A 0 kg set that wasn't done was just left blank last time, so keep it blank
  // (a done 0 kg set is real, e.g. a bodyweight pull-up).
  if (last?.setList?.length) return last.setList.map((s) => ({ weight: s.weightKg === 0 && !s.done ? "" : str(s.weightKg), reps: str(s.reps), done: false }));
  if (last) return Array.from({ length: targetSets }, () => ({ weight: str(last.weightKg), reps: str(last.reps), done: false }));
  return Array.from({ length: targetSets }, () => ({ weight: "", reps: "", done: false }));
}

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
  const finished = stats.finishedToday;

  // ---- today's workout
  const todayLogs = new Map(stats.todayLogs.map((l) => [l.exerciseId, l]));
  const toToday = (list: typeof todayRoutine.exercises): TodayExercise[] =>
    list.map((e) => {
      const log = todayLogs.get(e.id);
      const lastKg = stats.lastBefore.get(e.id) ?? null;
      const bestKg = stats.bestBefore.get(e.id) ?? null;
      let sets = initialSets(e.targetSets, log, stats.lastSessions.get(e.id));
      // Never a real weight on this exercise: a past "0" was almost always a
      // blank ticked by mistake, so start empty (0 is still one tap to type).
      if (!log && !bestKg) sets = sets.map((s) => (s.weight === "0" ? { ...s, weight: "" } : s));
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
    stats.todayLogs.length === 0
      ? null
      : (restOptions
          .map((o) => ({ weekday: o.weekday, hits: o.exercises.filter((e) => todayLogs.has(e.id)).length }))
          .sort((a, b) => b.hits - a.hits)
          .find((o) => o.hits > 0)?.weekday ?? null);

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
    const status: DayStatus =
      date > today ? "future" : trained.has(date) ? "trained" : date === today ? "today" : day.exercises.length === 0 ? "rest" : "missed";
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
    restOptions,
    restPick,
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
