import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPlan } from "../starter-plans";

test("plan sessions rotate across the chosen days in week order", () => {
  const plan = buildPlan("ppl", [4, 0, 2, 5]);
  assert.deepEqual(plan.map((d) => [d.weekday, d.title]), [
    [0, "Push"],
    [2, "Pull"],
    [4, "Legs"],
    [5, "Push"],
  ]);
  assert.ok(plan.every((d) => d.exercises.length >= 5));
});

test("full body alternates A and B", () => {
  assert.deepEqual(buildPlan("full-body", [0, 2, 4]).map((d) => d.title), ["Full body A", "Full body B", "Full body A"]);
});
