import { addDays } from "./dates";
import type { DateString } from "@/types/domain";

export type BodyWeightEntry = { date: DateString; weightKg: number };

export type BodyWeightStats = {
  latest: BodyWeightEntry | null;
  /**
   * Change from the most recent entry 7–14 / 30–60 days before the latest one.
   * Null when there's no entry in that window, so a long gap is never shown
   * as a "7 day" change.
   */
  change7: number | null;
  change30: number | null;
};

/** Most recent entry on or before `date`. `entries` must be sorted oldest first. */
function onOrBefore(entries: readonly BodyWeightEntry[], date: DateString): BodyWeightEntry | null {
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i]!.date <= date) return entries[i]!;
  }
  return null;
}

const round = (n: number) => Math.round(n * 100) / 100;

/** Latest weight and its change over ~7 and ~30 days. `entries` sorted oldest first. */
export function bodyWeightStats(entries: readonly BodyWeightEntry[]): BodyWeightStats {
  const latest = entries.at(-1) ?? null;
  if (!latest) return { latest: null, change7: null, change30: null };
  const change = (days: number) => {
    const ref = onOrBefore(entries, addDays(latest.date, -days));
    const inWindow = ref !== null && ref.date >= addDays(latest.date, -2 * days);
    return inWindow ? round(latest.weightKg - ref.weightKg) : null;
  };
  return { latest, change7: change(7), change30: change(30) };
}
