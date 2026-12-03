import type { DateString, LogEntry } from "@/types/domain";

export type SessionPoint = { date: DateString; weightKg: number; reps: number | null; isPr: boolean };

export type PersonalRecord = { exerciseId: string; date: DateString; weightKg: number; previousKg: number };

/** Completed logs for one exercise, oldest first, each flagged when it beat all earlier weights. */
export function exerciseHistory(logs: readonly LogEntry[], exerciseId: string): SessionPoint[] {
  const points = logs
    .filter((l) => l.done && l.exerciseId === exerciseId)
    .sort((a, b) => a.date.localeCompare(b.date));
  let best = -Infinity;
  return points.map((l, i) => {
    const isPr = i > 0 && l.weightKg > best;
    best = Math.max(best, l.weightKg);
    return { date: l.date, weightKg: l.weightKg, reps: l.reps, isPr };
  });
}

/** Heaviest completed weight per exercise. */
export function bestWeights(logs: readonly LogEntry[]): Map<string, number> {
  const best = new Map<string, number>();
  for (const l of logs) {
    if (!l.done) continue;
    best.set(l.exerciseId, Math.max(best.get(l.exerciseId) ?? 0, l.weightKg));
  }
  return best;
}

/** Most recent weight entered for each exercise before `beforeDate` (done or not). */
export function lastWeights(logs: readonly LogEntry[], beforeDate: DateString): Map<string, number> {
  const latest = new Map<string, { date: DateString; w: number }>();
  for (const l of logs) {
    if (l.date >= beforeDate) continue;
    const cur = latest.get(l.exerciseId);
    if (!cur || l.date > cur.date) latest.set(l.exerciseId, { date: l.date, w: l.weightKg });
  }
  return new Map([...latest].map(([id, v]) => [id, v.w]));
}

/**
 * Every time a completed weight beat the previous best for that exercise.
 * The first ever log is a baseline, not a record. Newest first.
 */
export function personalRecords(logs: readonly LogEntry[]): PersonalRecord[] {
  const sorted = logs.filter((l) => l.done).sort((a, b) => a.date.localeCompare(b.date));
  const best = new Map<string, number>();
  const records: PersonalRecord[] = [];
  for (const l of sorted) {
    const prev = best.get(l.exerciseId);
    if (prev !== undefined && l.weightKg > prev) {
      records.push({ exerciseId: l.exerciseId, date: l.date, weightKg: l.weightKg, previousKg: prev });
    }
    if (prev === undefined || l.weightKg > prev) best.set(l.exerciseId, l.weightKg);
  }
  return records.reverse();
}

/** Exercise ids ordered by how often they've been completed (most first). */
export function mostLogged(logs: readonly LogEntry[], limit: number): string[] {
  const counts = new Map<string, number>();
  for (const l of logs) if (l.done) counts.set(l.exerciseId, (counts.get(l.exerciseId) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id]) => id);
}
