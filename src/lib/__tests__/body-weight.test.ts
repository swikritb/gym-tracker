import { test } from "node:test";
import assert from "node:assert/strict";
import { bodyWeightStats } from "../body-weight";

test("no entries → nothing to show", () => {
  assert.deepEqual(bodyWeightStats([]), { latest: null, change7: null, change30: null });
});

test("changes compare against the entry on or before 7 / 30 days earlier", () => {
  const s = bodyWeightStats([
    { date: "2026-10-20", weightKg: 82 },
    { date: "2026-11-03", weightKg: 81.2 },
    { date: "2026-11-25", weightKg: 80.4 },
    { date: "2026-11-27", weightKg: 80.1 },
    { date: "2026-12-04", weightKg: 79.6 },
  ]);
  assert.deepEqual(s.latest, { date: "2026-12-04", weightKg: 79.6 });
  assert.equal(s.change7, -0.5); // vs 2026-11-27
  assert.equal(s.change30, -1.6); // vs 2026-11-03 (latest on or before 2026-11-04)
});

test("not enough history → change is null", () => {
  const s = bodyWeightStats([
    { date: "2026-12-01", weightKg: 80 },
    { date: "2026-12-04", weightKg: 79.5 },
  ]);
  assert.equal(s.change7, null);
  assert.equal(s.change30, null);
});
