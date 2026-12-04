/** ISO weekday: 0 = Monday … 6 = Sunday */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** Calendar date as `YYYY-MM-DD` (always in the user's timezone). */
export type DateString = string;

export type Exercise = {
  id: string;
  name: string;
  targetSets: number;
  repMin: number;
  repMax: number;
  notes: string | null;
  imagePath: string | null;
};

export type RoutineDay = {
  weekday: Weekday;
  title: string | null;
  exercises: Exercise[];
};

/** Status of a single calendar day for streak purposes. */
export type DayStatus = "trained" | "rest" | "missed" | "today" | "future" | "before";

export type LogEntry = {
  exerciseId: string;
  date: DateString;
  weightKg: number;
  reps: number | null;
  done: boolean;
};

export type Profile = {
  id: string;
  displayName: string | null;
  timezone: string;
  email: string | null;
};
