import { test } from "node:test";
import assert from "node:assert/strict";
import { bestWeights, exerciseHistory, personalRecords } from "../records";

const logs = [
  { exerciseId: "bench", date: "2026-11-01", weightKg: 80, reps: 8, done: true },
  { exerciseId: "bench", date: "2026-11-05", weightKg: 80, reps: 8, done: true },
  { exerciseId: "bench", date: "2026-11-09", weightKg: 82.5, reps: 6, done: true },
  { exerciseId: "bench", date: "2026-11-12", weightKg: 90, reps: 6, done: false },
];

test("the first log is a baseline; only a heavier completed log is a PR", () => {
  assert.equal(personalRecords(logs).length, 1);
  assert.deepEqual(
    exerciseHistory(logs, "bench").map((p) => p.isPr),
    [false, false, true],
  );
});

test("unfinished sets never count as a best", () => {
  assert.equal(bestWeights(logs).get("bench"), 82.5);
});
