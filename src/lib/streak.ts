import type { DateString, DayStatus, Weekday } from "@/types/domain";
import { addDays, weekdayOf } from "./dates";

/**
 * Schedule-aware streaks.
 *
 * A streak is a run of calendar days with no MISSED workout day:
 *  - trained day          → extends the streak
 *  - scheduled rest day   → neutral: keeps the streak alive and counts as a day
 *  - workout day skipped  → breaks the streak
 *  - today, not yet done  → pending: never breaks the streak
 *
 * Rest days only count once the run contains a trained day, so a streak
 * always starts on a day you actually trained. Training on a rest day counts.
 *
 * Note: rest days come from the CURRENT weekly routine, so changing the
 * routine re-interprets past days. Fine for a personal app.
 */
export type StreakInput = {
  trainedDates: ReadonlySet<DateString>;
  restWeekdays: ReadonlySet<Weekday>;
  /** First day that can count (e.g. account creation). Earlier days are ignored. */
  startDate: DateString;
  today: DateString;
};

export type StreakResult = {
  /** Current streak length in days (trained + rest days). */
  current: number;
  /** Trained sessions inside the current streak. */
  sessions: number;
  /** Longest streak ever, in days. */
  longest: number;
  /** True when today is a workout day that hasn't been trained yet. */
  todayPending: boolean;
};

export function dayStatus(date: DateString, input: StreakInput): DayStatus {
  const { trainedDates, restWeekdays, startDate, today } = input;
  if (date > today) return "future";
  if (trainedDates.has(date)) return "trained";
  if (date < startDate) return "before";
  if (date === today) return restWeekdays.has(weekdayOf(date)) ? "rest" : "today";
  return restWeekdays.has(weekdayOf(date)) ? "rest" : "missed";
}

export function computeStreak(input: StreakInput): StreakResult {
  const { startDate, today, trainedDates } = input;
  // The earliest relevant day: account start, or an earlier logged workout.
  let first = startDate;
  for (const d of trainedDates) if (d < first) first = d;

  let run = 0; // days in the current run, up to and including the last trained day
  let sessions = 0;
  let pendingRest = 0; // rest days after the last trained day
  let longest = 0;

  for (let d = first; d <= today; d = addDays(d, 1)) {
    const status = dayStatus(d, { ...input, startDate: first });
    if (status === "trained") {
      run += (run > 0 ? pendingRest : 0) + 1;
      sessions += 1;
      pendingRest = 0;
    } else if (status === "rest") {
      if (run > 0) pendingRest += 1;
    } else if (status === "missed") {
      run = 0;
      sessions = 0;
      pendingRest = 0;
    }
    // "today" (pending) and "before" change nothing.
    if (run > 0) longest = Math.max(longest, run + pendingRest);
  }

  const current = run > 0 ? run + pendingRest : 0;
  return {
    current,
    sessions: current > 0 ? sessions : 0,
    longest,
    todayPending: dayStatus(today, { ...input, startDate: first }) === "today",
  };
}

/** Status for each day in `[from, to]`, oldest first. */
export function statusRange(from: DateString, to: DateString, input: StreakInput) {
  const days: { date: DateString; status: DayStatus }[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push({ date: d, status: dayStatus(d, input) });
  return days;
}
