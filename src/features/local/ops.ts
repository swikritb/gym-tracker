/**
 * Changes made in the app, as plain records. Each one is applied to the phone's
 * copy right away (`apply`, pure) and queued until the server has it
 * (./store.ts sends them in order). Every op is idempotent, so sending one
 * twice (e.g. the reply was lost) is harmless; new routine items get their ids
 * here, on the phone, for the same reason.
 */
import type { DateString, Exercise, Weekday } from "@/types/domain";
import { summarize } from "./derive";
import type { LoggedSet, Replica } from "./types";

export type Op =
  /** All sets of one exercise on one day. `refresh`: ticks changed (not just typing). */
  | { t: "sets"; date: DateString; exerciseId: string; sets: LoggedSet[]; refresh: boolean }
  | { t: "finish"; date: DateString; title: string | null; at: string }
  | { t: "bodyWeight"; date: DateString; weightKg: number }
  | { t: "bodyWeightDelete"; date: DateString }
  | { t: "dayTitle"; weekday: Weekday; title: string | null }
  | { t: "addItems"; weekday: Weekday; items: { itemId: string; exerciseId: string }[] }
  | { t: "removeItem"; itemId: string }
  | { t: "restoreItem"; weekday: Weekday; itemId: string; exerciseId: string; index: number }
  | { t: "reorder"; weekday: Weekday; itemIds: string[] }
  /**
   * Create or edit an exercise (its id is made on the phone). `photo`: a new
   * photo waiting on the phone (./photos.ts) — `exercise.imagePath` is then
   * `local:<key>` until the server has it; `removePhoto`: drop the current one.
   */
  | { t: "exercise"; exercise: Exercise; photo: string | null; removePhoto: boolean }
  /** Delete an exercise everywhere, with its history (like the server's cascade). */
  | { t: "exerciseDelete"; exerciseId: string };

/** Marks a photo that's still on the phone: `local:<key>`. */
export const LOCAL_PHOTO = "local:";

/**
 * Ops with the same key replace each other: only the latest needs sending
 * (the latest sets of an exercise, the latest title of a day…). Others are
 * all kept, in order.
 */
export function keyOf(op: Op): string | null {
  switch (op.t) {
    case "sets":
      return `sets|${op.date}|${op.exerciseId}`;
    case "finish":
      return `finish|${op.date}`;
    case "bodyWeight":
    case "bodyWeightDelete":
      return `bw|${op.date}`;
    case "dayTitle":
      return `title|${op.weekday}`;
    case "reorder":
      return `order|${op.weekday}`;
    case "exercise":
      return `ex|${op.exercise.id}`;
    case "exerciseDelete":
      return `ex|${op.exerciseId}`;
    default:
      return null;
  }
}

/** The replica with this change made. Never mutates its input. */
export function apply(r: Replica, op: Op): Replica {
  switch (op.t) {
    case "sets": {
      const log = summarize(op.exerciseId, op.sets);
      return withWorkout(r, op.date, (w) => ({ ...w, logs: [...w.logs.filter((l) => l.exerciseId !== op.exerciseId), log] }));
    }
    case "finish":
      return withWorkout(r, op.date, (w) => ({ ...w, completedAt: op.at, title: op.title }));
    case "bodyWeight": {
      const rest = r.bodyWeights.filter((b) => b.date !== op.date);
      return { ...r, bodyWeights: [...rest, { date: op.date, weightKg: op.weightKg }].sort((a, b) => (a.date < b.date ? -1 : 1)) };
    }
    case "bodyWeightDelete":
      return { ...r, bodyWeights: r.bodyWeights.filter((b) => b.date !== op.date) };
    case "dayTitle":
      return withDay(r, op.weekday, (d) => ({ ...d, title: op.title }));
    case "addItems":
      return withDay(r, op.weekday, (d) => {
        const on = new Set(d.items.map((i) => i.exerciseId));
        return { ...d, items: [...d.items, ...op.items.filter((i) => !on.has(i.exerciseId))] };
      });
    case "removeItem":
      return { ...r, routine: r.routine.map((d) => ({ ...d, items: d.items.filter((i) => i.itemId !== op.itemId) })) };
    case "restoreItem":
      return withDay(r, op.weekday, (d) => {
        if (d.items.some((i) => i.exerciseId === op.exerciseId)) return d;
        const items = [...d.items];
        items.splice(Math.min(op.index, items.length), 0, { itemId: op.itemId, exerciseId: op.exerciseId });
        return { ...d, items };
      });
    case "reorder":
      return withDay(r, op.weekday, (d) => {
        const at = new Map(op.itemIds.map((id, i) => [id, i]));
        // Items the op doesn't know (added elsewhere meanwhile) keep to the end.
        const items = [...d.items].sort((a, b) => (at.get(a.itemId) ?? Infinity) - (at.get(b.itemId) ?? Infinity));
        return { ...d, items };
      });
    case "exercise": {
      const existing = r.exercises.find((e) => e.id === op.exercise.id);
      // The photo: a new one on the phone, removed, or whatever it has now.
      const imagePath = op.photo ? LOCAL_PHOTO + op.photo : op.removePhoto ? null : (existing?.imagePath ?? null);
      const rest = r.exercises.filter((e) => e.id !== op.exercise.id);
      return { ...r, exercises: [...rest, { ...op.exercise, imagePath }].sort((a, b) => a.name.localeCompare(b.name)) };
    }
    case "exerciseDelete":
      return {
        ...r,
        exercises: r.exercises.filter((e) => e.id !== op.exerciseId),
        routine: r.routine.map((d) => ({ ...d, items: d.items.filter((i) => i.exerciseId !== op.exerciseId) })),
        workouts: r.workouts.map((w) =>
          w.logs.some((l) => l.exerciseId === op.exerciseId) ? { ...w, logs: w.logs.filter((l) => l.exerciseId !== op.exerciseId) } : w,
        ),
      };
  }
}

/**
 * A newer change with the same key replacing an unsent one. Exercise edits
 * keep the earlier one's place in the queue (later changes may need the
 * exercise to exist) and its photo, unless this edit changes the photo.
 */
export function supersede(older: Op, newer: Op): { op: Op; inPlace: boolean } {
  if (newer.t === "exercise") {
    const keepPhoto = older.t === "exercise" && newer.photo === null && !newer.removePhoto;
    return { op: keepPhoto ? { ...newer, photo: older.photo, removePhoto: older.removePhoto } : newer, inPlace: true };
  }
  return { op: newer, inPlace: newer.t === "exerciseDelete" };
}

/** Whether an unsent change is about this exercise (dropped when it's deleted). */
export function mentionsExercise(op: Op, exerciseId: string): boolean {
  switch (op.t) {
    case "sets":
    case "restoreItem":
      return op.exerciseId === exerciseId;
    case "addItems":
      return op.items.some((i) => i.exerciseId === exerciseId);
    default:
      return false;
  }
}

function withWorkout(r: Replica, date: DateString, change: (w: Replica["workouts"][number]) => Replica["workouts"][number]): Replica {
  const existing = r.workouts.find((w) => w.date === date);
  const workout = change(existing ?? { date, title: null, completedAt: null, logs: [] });
  const others = r.workouts.filter((w) => w.date !== date);
  return { ...r, workouts: [...others, workout].sort((a, b) => (a.date < b.date ? -1 : 1)) };
}

function withDay(r: Replica, weekday: Weekday, change: (d: Replica["routine"][number]) => Replica["routine"][number]): Replica {
  return { ...r, routine: r.routine.map((d) => (d.weekday === weekday ? change(d) : d)) };
}
