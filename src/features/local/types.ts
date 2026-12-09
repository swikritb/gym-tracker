import type { BodyWeightEntry } from "@/lib/body-weight";
import type { DateString, Exercise, RoutineDay, Weekday } from "@/types/domain";

/**
 * The signed-in user's whole training data, kept on the phone so every screen
 * works with no signal. Small (a few hundred KB after years of training), so
 * it's fetched whole from /api/replica and stored as one JSON value.
 */
export type Replica = {
  userId: string;
  profile: { displayName: string | null; timezone: string; email: string | null; startDate: DateString };
  /** Whole exercise library, alphabetical. */
  exercises: Exercise[];
  /** 7 days, Monday first; items in order. */
  routine: { weekday: Weekday; title: string | null; items: { itemId: string; exerciseId: string }[] }[];
  /** Every workout day, oldest first. */
  workouts: Workout[];
  /** Oldest first. */
  bodyWeights: BodyWeightEntry[];
  /** Newest log write the copy includes: the next fetch asks only for logs since then. */
  cursor?: string | null;
  /** Server reply only: workouts carry just the logs changed since the cursor (merge.ts). */
  partial?: boolean;
};

export type Workout = { date: DateString; title: string | null; completedAt: string | null; logs: Log[] };

export type LoggedSet = { weightKg: number; reps: number | null; done: boolean };

/**
 * One exercise on one day. weightKg/reps/sets/done summarise the sets (heaviest
 * completed set), exactly as the database does in save_exercise_sets.
 * `setList` is null for logs from before per-set logging.
 */
export type Log = { exerciseId: string; weightKg: number; reps: number | null; sets: number | null; done: boolean; setList: LoggedSet[] | null };

export type RoutineItem = { itemId: string; exercise: Exercise };
export type RoutineDayWithItems = RoutineDay & { items: RoutineItem[] };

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
  /** The day's sets if logged, else pre-filled from last session (or the target). */
  sets: SetRow[];
  isNewPr: boolean;
};

/** One completed session of an exercise. `isPr`: beat every earlier weight (the first ever is a baseline). */
export type SessionPoint = { date: DateString; weightKg: number; reps: number | null; isPr: boolean };

export type LiftSeries = {
  id: string;
  name: string;
  /** The last 12 sessions, for the chart. */
  points: (SessionPoint & { label: string })[];
  /** Heaviest point within `points` (chart highlight). */
  bestIndex: number;
  /** All-time best, over the whole history — not just the charted sessions. */
  bestKg: number;
};
