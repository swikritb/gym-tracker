import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeExerciseName, sameExerciseName, similarExercises } from "../exercise-name";

test("names match ignoring capitals and extra spaces", () => {
  assert.equal(normalizeExerciseName("  Bench   Press "), "bench press");
  assert.ok(sameExerciseName("bench press", "Bench Press"));
  assert.ok(!sameExerciseName("Bench Press", "Incline Bench Press"));
});

test("similar names: either contains the other, exact match excluded", () => {
  const lib = [{ name: "Bench Press" }, { name: "Incline Bench Press" }, { name: "Squat" }];
  assert.deepEqual(
    similarExercises(lib, "bench").map((e) => e.name),
    ["Bench Press", "Incline Bench Press"],
  );
  assert.deepEqual(
    similarExercises(lib, "Bench Press").map((e) => e.name),
    ["Incline Bench Press"],
  );
  assert.deepEqual(similarExercises(lib, "be"), []);
});
