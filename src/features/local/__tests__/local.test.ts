import { test } from "node:test";
import assert from "node:assert/strict";
import { dashboard, liftPoints, pastDay, summarize, trainedDates } from "../derive";
import { apply, keyOf, supersede, withoutExercise, type Op } from "../ops";
import { mergeReplica } from "../merge";
import type { Log, Replica } from "../types";
import type { Exercise, Weekday } from "@/types/domain";

const ex = (id: string, name: string): Exercise => ({ id, name, targetSets: 3, repMin: 8, repMax: 12, notes: null, imagePath: null });
const BENCH = ex("b", "Bench");
const SQUAT = ex("s", "Squat");

const log = (exerciseId: string, weightKg: number, done = true): Log => ({
  exerciseId,
  weightKg,
  reps: 8,
  sets: done ? 3 : null,
  done,
  setList: [{ weightKg, reps: 8, done }],
});

// Mon 2026-11-30 … Today = Wed 2026-12-02. Bench on Monday's plan, Squat on Wednesday's.
function replica(): Replica {
  return {
    userId: "u",
    profile: { displayName: "Sam", timezone: "UTC", email: null, startDate: "2026-11-01" },
    exercises: [BENCH, SQUAT],
    routine: ([0, 1, 2, 3, 4, 5, 6] as Weekday[]).map((weekday) => ({
      weekday,
      title: weekday === 2 ? "Legs" : null,
      items: weekday === 0 ? [{ itemId: "i1", exerciseId: "b" }] : weekday === 2 ? [{ itemId: "i2", exerciseId: "s" }] : [],
    })),
    workouts: [
      { date: "2026-11-23", title: null, completedAt: null, logs: [log("b", 60)] },
      { date: "2026-11-30", title: null, completedAt: null, logs: [log("b", 70), log("s", 100, false)] },
    ],
    bodyWeights: [],
  };
}

test("summarize picks the heaviest completed set, like save_exercise_sets", () => {
  const l = summarize("b", [
    { weightKg: 100, reps: 3, done: false },
    { weightKg: 80, reps: 5, done: true },
    { weightKg: 80, reps: 8, done: true },
  ]);
  assert.deepEqual([l.weightKg, l.reps, l.sets, l.done], [80, 8, 2, true]);
  const none = summarize("b", [{ weightKg: 50, reps: null, done: false }]);
  assert.deepEqual([none.weightKg, none.sets, none.done], [50, null, false]);
});

test("PRs: the first session is a baseline, later heavier ones are PRs", () => {
  const points = liftPoints(replica()).get("b")!;
  assert.deepEqual(
    points.map((p) => [p.date, p.isPr]),
    [
      ["2026-11-23", false],
      ["2026-11-30", true],
    ],
  );
  // An unticked log isn't a session.
  assert.equal(liftPoints(replica()).has("s"), false);
});

test("trained = any ticked exercise or a finished workout", () => {
  const r = replica();
  r.workouts.push({ date: "2026-12-01", title: null, completedAt: "2026-12-01T10:00:00Z", logs: [] });
  assert.deepEqual([...trainedDates(r)].sort(), ["2026-11-23", "2026-11-30", "2026-12-01"]);
});

test("dashboard: today's plan pre-fills from the last session and compares with earlier bests", () => {
  const d = dashboard(replica(), "2026-12-02");
  assert.equal(d.todayTitle, "Legs");
  const squat = d.exercises[0]!;
  // Last Squat was entered but not ticked: still pre-fills, but there's no best yet.
  assert.deepEqual([squat.lastKg, squat.bestKg, squat.sets[0]!.weight], [100, null, "100"]);
  assert.equal(d.lifts[0]!.bestKg, 70);
  assert.deepEqual(
    d.records.map((r) => [r.exerciseId, r.weightKg, r.previousKg]),
    [["b", 70, 60]],
  );
});

test("a change made offline shows on every screen at once", () => {
  const r = apply(replica(), { t: "sets", date: "2026-12-02", exerciseId: "s", sets: [{ weightKg: 110, reps: 5, done: true }], refresh: true });
  const d = dashboard(r, "2026-12-02");
  assert.deepEqual(d.exercises[0]!.sets, [{ weight: "110", reps: "5", done: true }]);
  assert.equal(trainedDates(r).has("2026-12-02"), true);
  assert.equal(d.week[2]!.status, "trained");
  // Nothing else in the replica was touched.
  assert.equal(replica().workouts.length, 2);
});

test("finish marks the day done even with nothing ticked", () => {
  const r = apply(replica(), { t: "finish", date: "2026-12-02", title: "Legs", at: "2026-12-02T09:00:00Z" });
  assert.equal(dashboard(r, "2026-12-02").finished, true);
});

test("routine ops: add skips duplicates, restore goes back in place, reorder keeps unknown items last", () => {
  let r = apply(replica(), {
    t: "addItems",
    weekday: 0,
    items: [
      { itemId: "x", exerciseId: "b" },
      { itemId: "i3", exerciseId: "s" },
    ],
  });
  assert.deepEqual(
    r.routine[0]!.items.map((i) => i.itemId),
    ["i1", "i3"],
  );
  r = apply(r, { t: "removeItem", itemId: "i1" });
  r = apply(r, { t: "restoreItem", weekday: 0, itemId: "i4", exerciseId: "b", index: 0 });
  assert.deepEqual(
    r.routine[0]!.items.map((i) => i.itemId),
    ["i4", "i3"],
  );
  r = apply(r, { t: "addItems", weekday: 0, items: [{ itemId: "i5", exerciseId: "z" }] });
  r = apply(r, { t: "reorder", weekday: 0, itemIds: ["i3", "i4"] });
  assert.deepEqual(
    r.routine[0]!.items.map((i) => i.itemId),
    ["i3", "i4", "i5"],
  );
});

test("body weight: one entry per day, kept in date order; delete removes it", () => {
  let r = apply(replica(), { t: "bodyWeight", date: "2026-12-02", weightKg: 80 });
  r = apply(r, { t: "bodyWeight", date: "2026-11-30", weightKg: 81 });
  r = apply(r, { t: "bodyWeight", date: "2026-12-02", weightKg: 79.5 });
  assert.deepEqual(r.bodyWeights, [
    { date: "2026-11-30", weightKg: 81 },
    { date: "2026-12-02", weightKg: 79.5 },
  ]);
  assert.deepEqual(apply(r, { t: "bodyWeightDelete", date: "2026-11-30" }).bodyWeights.length, 1);
});

test("only the latest of the same change is kept; different changes all are", () => {
  const sets = (date: string): Op => ({ t: "sets", date, exerciseId: "b", sets: [], refresh: false });
  assert.equal(keyOf(sets("2026-12-01")), keyOf(sets("2026-12-01")));
  assert.notEqual(keyOf(sets("2026-12-01")), keyOf(sets("2026-12-02")));
  assert.equal(keyOf({ t: "bodyWeight", date: "2026-12-01", weightKg: 80 }), keyOf({ t: "bodyWeightDelete", date: "2026-12-01" }));
  assert.equal(keyOf({ t: "removeItem", itemId: "i1" }), null);
});

test("past day: logged exercises plus the plan, or another day's plan", () => {
  const d = pastDay(replica(), "2026-11-30");
  assert.deepEqual(
    d.exercises.map((e) => [e.id, e.sets[0]!.weight]),
    [
      ["b", "70"],
      ["s", "100"],
    ],
  );
  const asLegs = pastDay(replica(), "2026-12-01", 2);
  assert.deepEqual([asLegs.title, asLegs.exercises.map((e) => e.id)], ["Legs", ["s"]]);
});

test("a partial fetch merges changed logs into the copy; deleted exercises' logs go", () => {
  const prev = replica();
  const next: Replica = {
    ...replica(),
    exercises: [BENCH], // Squat deleted elsewhere
    workouts: [
      { date: "2026-11-23", title: null, completedAt: null, logs: [] },
      { date: "2026-11-30", title: null, completedAt: "2026-11-30T10:00:00Z", logs: [log("b", 72.5)] },
      { date: "2026-12-01", title: null, completedAt: null, logs: [log("b", 75)] },
    ],
    partial: true,
    cursor: "2026-12-01T10:00:00Z",
  };
  const m = mergeReplica(prev, next);
  assert.equal(m.partial, undefined);
  assert.equal(m.cursor, "2026-12-01T10:00:00Z");
  assert.deepEqual(
    m.workouts.map((w) => [w.date, w.completedAt, w.logs.map((l) => [l.exerciseId, l.weightKg])]),
    [
      ["2026-11-23", null, [["b", 60]]], // unchanged log kept
      ["2026-11-30", "2026-11-30T10:00:00Z", [["b", 72.5]]], // replaced in place; Squat's log gone with Squat
      ["2026-12-01", null, [["b", 75]]], // new day
    ],
  );
  // A full reply replaces the copy.
  assert.deepEqual(mergeReplica(prev, { ...next, partial: false }).workouts[1]!.logs.length, 1);
  assert.throws(() => mergeReplica(null, next));
});

test("exercises: made and edited on the phone; the photo stays until changed; delete takes its history", () => {
  const press = { id: "p", name: "Press", targetSets: 3, repMin: 5, repMax: 8, notes: null, imagePath: null };
  let r = apply(replica(), { t: "exercise", exercise: press, photo: "k1", removePhoto: false, create: true });
  assert.deepEqual(
    r.exercises.map((e) => [e.name, e.imagePath]),
    [
      ["Bench", null],
      ["Press", "local:k1"],
      ["Squat", null],
    ],
  );
  r = apply(r, { t: "exercise", exercise: { ...press, repMax: 10 }, photo: null, removePhoto: false, create: false });
  assert.deepEqual([r.exercises[1]!.repMax, r.exercises[1]!.imagePath], [10, "local:k1"]);
  r = apply(r, { t: "exercise", exercise: press, photo: null, removePhoto: true, create: false });
  assert.equal(r.exercises[1]!.imagePath, null);
  r = apply(replica(), { t: "exerciseDelete", exerciseId: "b" });
  assert.deepEqual([r.exercises.map((e) => e.id), r.routine[0]!.items, r.workouts[0]!.logs], [["s"], [], []]);
});

test("a newer exercise edit keeps the queued one's place and photo; delete drops changes about it", () => {
  const press = { id: "p", name: "Press", targetSets: 3, repMin: 5, repMax: 8, notes: null, imagePath: null };
  const created: Op = { t: "exercise", exercise: press, photo: "k1", removePhoto: false, create: true };
  const edited: Op = { t: "exercise", exercise: { ...press, name: "OHP" }, photo: null, removePhoto: false, create: false };
  const s = supersede(created, edited);
  assert.equal(s.inPlace, true);
  assert.deepEqual(s.op.t === "exercise" && [s.op.exercise.name, s.op.photo, s.op.create], ["OHP", "k1", true]);
  // An edit of an exercise that's gone doesn't bring it back.
  assert.equal(apply(replica(), edited).exercises.length, 2);
  assert.equal(keyOf(edited), keyOf({ t: "exerciseDelete", exerciseId: "p" }));
  const add: Op = {
    t: "addItems",
    weekday: 0,
    items: [
      { itemId: "i", exerciseId: "p" },
      { itemId: "j", exerciseId: "b" },
    ],
  };
  assert.deepEqual(withoutExercise(add, "p"), { ...add, items: [{ itemId: "j", exerciseId: "b" }] }); // the other add stays
  assert.equal(withoutExercise({ t: "sets", date: "2026-12-01", exerciseId: "p", sets: [], refresh: false }, "p"), null);
  const title: Op = { t: "dayTitle", weekday: 0, title: null };
  assert.equal(withoutExercise(title, "p"), title);
});

test("an edit never cancels a queued delete; a refused create takes its queued edits with it", () => {
  const press = { id: "p", name: "Press", targetSets: 3, repMin: 5, repMax: 8, notes: null, imagePath: null };
  const del: Op = { t: "exerciseDelete", exerciseId: "p" };
  const edit: Op = { t: "exercise", exercise: press, photo: null, removePhoto: false, create: false };
  assert.deepEqual(supersede(del, edit).op, del);
  assert.equal(withoutExercise(edit, "p"), null);
  assert.equal(withoutExercise(edit, "q"), edit);
});
