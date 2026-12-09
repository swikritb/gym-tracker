import type { Replica } from "./types";

/**
 * The phone's copy after a fetch. A full reply replaces it; a partial one
 * (only logs written since the copy's cursor — see app/api/replica) brings
 * everything else whole, and its logs replace the copy's for the same day and
 * exercise. Logs of exercises that no longer exist go (deleted with them).
 */
export function mergeReplica(prev: Replica | null, next: Replica): Replica {
  const { partial, ...reply } = next;
  if (!partial) return reply;
  if (!prev || prev.userId !== next.userId) throw new Error("A partial reply needs the copy it was asked for");
  const exercises = new Set(reply.exercises.map((e) => e.id));
  const before = new Map(prev.workouts.map((w) => [w.date, w.logs]));
  return {
    ...reply,
    workouts: reply.workouts.map((w) => {
      const changed = new Map(w.logs.map((l) => [l.exerciseId, l]));
      const old = before.get(w.date) ?? [];
      const had = new Set(old.map((l) => l.exerciseId));
      const logs = [...old.map((l) => changed.get(l.exerciseId) ?? l), ...w.logs.filter((l) => !had.has(l.exerciseId))];
      return { ...w, logs: byExercise(logs.filter((l) => exercises.has(l.exerciseId))) };
    }),
  };
}

/** A day's logs in one fixed order, the same from a full or a partial fetch. */
export function byExercise<T extends { exerciseId: string }>(logs: T[]): T[] {
  return [...logs].sort((a, b) => (a.exerciseId < b.exerciseId ? -1 : a.exerciseId > b.exerciseId ? 1 : 0));
}
