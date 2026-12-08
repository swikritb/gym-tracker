import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPlan, PLANS } from "../starter-plans";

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

test("only one plan is recommended for any number of days", () => {
  for (let n = 1; n <= 7; n++) assert.equal(PLANS.filter((p) => p.bestFor(n)).length, 1, `${n} days`);
});
