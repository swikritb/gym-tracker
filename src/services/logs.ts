import "server-only";
import { cache } from "react";
import { requireUser } from "@/lib/supabase/server";
import type { DateString } from "@/types/domain";

/** One completed session of an exercise. `isPr`: beat every earlier weight (the first ever is a baseline). */
export type SessionPoint = { date: DateString; weightKg: number; reps: number | null; isPr: boolean };

export type PersonalRecord = { exerciseId: string; date: DateString; weightKg: number; previousKg: number };

export type DashboardStats = {
  /** Today in the user's timezone, as the database sees it. */
  today: DateString;
  /** The 4 most-trained exercises: last 12 sessions each, plus the all-time best. */
  lifts: { id: string; bestKg: number; points: SessionPoint[] }[];
  /** The 4 newest personal records. */
  records: PersonalRecord[];
  /** Best completed weight per exercise before today. */
  bestBefore: Map<string, number>;
  /** Most recent weight entered per exercise before today (ticked or not). */
  lastBefore: Map<string, number>;
  /** Most recent session per exercise before today; `setList` is null for logs from before per-set logging. */
  lastSessions: Map<
    string,
    { weightKg: number; reps: number | null; sets: number | null; setList: { weightKg: number; reps: number | null; done: boolean }[] | null }
  >;
  todayLogs: {
    exerciseId: string;
    weightKg: number;
    reps: number | null;
    done: boolean;
    sets: number | null;
    setList: { weightKg: number; reps: number | null; done: boolean }[] | null;
  }[];
  finishedToday: boolean;
  trainedDates: Set<DateString>;
};

type RawStats = {
  today: string;
  lifts: { id: string; bestKg: number | string; points: { date: string; weightKg: number | string; reps: number | null; isPr: boolean }[] }[];
  records: { exerciseId: string; date: string; weightKg: number | string; previousKg: number | string }[];
  bestBefore: Record<string, number | string>;
  lastBefore: Record<string, number | string>;
  lastSessions?: Record<
    string,
    {
      weightKg: number | string;
      reps: number | null;
      sets: number | null;
      setList: { weightKg: number | string; reps: number | null; done?: boolean }[] | null;
    }
  >;
  todayLogs: {
    exerciseId: string;
    weightKg: number | string;
    reps: number | null;
    done: boolean;
    sets?: number | null;
    setList?: { weightKg: number | string; reps: number | null; done: boolean }[] | null;
  }[];
  finishedToday: boolean;
  trainedDates: string[];
};

const toMap = (o: Record<string, number | string>) => new Map(Object.entries(o).map(([k, v]) => [k, Number(v)]));

/**
 * Everything the dashboard shows, worked out in the database in one round
 * trip (see dashboard_stats in supabase/migrations/20261207000000_stats.sql),
 * so it stays fast however long the training history gets.
 */
export const getDashboardStats = cache(async (): Promise<DashboardStats> => {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("dashboard_stats");
  if (error) throw new Error(`Could not load your stats: ${error.message}`);
  const raw = data as unknown as RawStats;
  return {
    today: raw.today,
    lifts: raw.lifts.map((l) => ({
      id: l.id,
      bestKg: Number(l.bestKg),
      points: l.points.map((p) => ({ date: p.date, weightKg: Number(p.weightKg), reps: p.reps, isPr: p.isPr })),
    })),
    records: raw.records.map((r) => ({ exerciseId: r.exerciseId, date: r.date, weightKg: Number(r.weightKg), previousKg: Number(r.previousKg) })),
    bestBefore: toMap(raw.bestBefore),
    lastBefore: toMap(raw.lastBefore),
    lastSessions: new Map(
      Object.entries(raw.lastSessions ?? {}).map(([id, s]) => [
        id,
        {
          weightKg: Number(s.weightKg),
          reps: s.reps,
          sets: s.sets,
          setList: s.setList?.map((x) => ({ weightKg: Number(x.weightKg), reps: x.reps, done: x.done ?? true })) ?? null,
        },
      ]),
    ),
    todayLogs: raw.todayLogs.map((l) => ({
      exerciseId: l.exerciseId,
      weightKg: Number(l.weightKg),
      reps: l.reps,
      done: l.done,
      sets: l.sets ?? null,
      setList: l.setList?.map((x) => ({ weightKg: Number(x.weightKg), reps: x.reps, done: x.done })) ?? null,
    })),
    finishedToday: raw.finishedToday,
    trainedDates: new Set(raw.trainedDates),
  };
});

/** Dates the user trained: any exercise ticked off, or the workout marked finished. */
export const getTrainedDates = cache(async (): Promise<Set<DateString>> => {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("trained_dates");
  if (error) throw new Error(`Could not load workouts: ${error.message}`);
  return new Set(data);
});

/** Exercises the user has completed at least once, most-trained first. */
export const getExerciseStats = cache(async () => {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("exercise_stats")
    .select("exercise_id, sessions, best_kg")
    .order("sessions", { ascending: false })
    .order("exercise_id");
  if (error) throw new Error(`Could not load your stats: ${error.message}`);
  return data.map((r) => ({ exerciseId: r.exercise_id, sessions: r.sessions, bestKg: Number(r.best_kg) }));
});

/** Every completed session of one exercise, oldest first. */
export async function getLiftHistory(exerciseId: string): Promise<SessionPoint[]> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("lift_points").select("date, weight_kg, reps, is_pr").eq("exercise_id", exerciseId).order("date");
  if (error) throw new Error(`Could not load workout history: ${error.message}`);
  return data.map((r) => ({ date: r.date, weightKg: Number(r.weight_kg), reps: r.reps, isPr: r.is_pr }));
}

export type DayLog = {
  /** The day's workout title, if one was saved. */
  title: string | null;
  finished: boolean;
  /** Logged exercises. `setList` is null for logs from before per-set logging. */
  logs: {
    exerciseId: string;
    weightKg: number;
    reps: number | null;
    sets: number | null;
    done: boolean;
    setList: { weightKg: number; reps: number | null; done: boolean }[] | null;
  }[];
};

/** Everything logged on one day, with each exercise's sets (for editing a past day). */
export const getDayLog = cache(async (date: DateString): Promise<DayLog> => {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("workouts")
    .select("title, completed_at, exercise_logs(exercise_id, weight_kg, reps, sets, done, exercise_sets(set_no, weight_kg, reps, done))")
    .eq("workout_date", date)
    .maybeSingle();
  if (error) throw new Error(`Could not load that day: ${error.message}`);
  if (!data) return { title: null, finished: false, logs: [] };
  return {
    title: data.title,
    finished: data.completed_at !== null,
    logs: data.exercise_logs.map((l) => ({
      exerciseId: l.exercise_id,
      weightKg: Number(l.weight_kg),
      reps: l.reps,
      sets: l.sets,
      done: l.done,
      setList: l.exercise_sets.length
        ? [...l.exercise_sets].sort((a, b) => a.set_no - b.set_no).map((s) => ({ weightKg: Number(s.weight_kg), reps: s.reps, done: s.done }))
        : null,
    })),
  };
});
