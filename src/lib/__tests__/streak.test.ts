import { test } from "node:test";
import assert from "node:assert/strict";
import { computeStreak } from "../streak";
import type { Weekday } from "@/types/domain";

// Week of Mon 2026-11-30. Rest days: Wednesday (2) and Sunday (6).
const restWeekdays = new Set<Weekday>([2, 6]);
const run = (trained: string[], today: string, startDate = "2026-11-01") =>
  computeStreak({ trainedDates: new Set(trained), restWeekdays, startDate, today });

test("a scheduled rest day keeps the streak alive", () => {
  // Mon ✓ Tue ✓ Wed rest Thu ✓ Fri ✓
  const r = run(["2026-11-30", "2026-12-01", "2026-12-03", "2026-12-04"], "2026-12-04", "2026-11-30");
  assert.equal(r.current, 5);
  assert.equal(r.sessions, 4);
});

test("today is pending, never missed", () => {
  const r = run(["2026-11-30", "2026-12-01", "2026-12-03"], "2026-12-04", "2026-11-30");
  assert.equal(r.current, 4);
  assert.equal(r.todayPending, true);
});

test("a missed workout day resets the streak", () => {
  // Thu missed, Fri trained
  const r = run(["2026-11-30", "2026-12-01", "2026-12-04"], "2026-12-04", "2026-11-30");
  assert.equal(r.current, 1);
  assert.equal(r.longest, 3);
});

test("rest days count only after the first session", () => {
  // Sun rest, Mon missed, Tue trained, Wed (today) rest
  const r = run(["2026-12-01"], "2026-12-02", "2026-11-29");
  assert.equal(r.current, 2);
});

test("no sessions means no streak", () => {
  const r = run([], "2026-12-04", "2026-12-04");
  assert.equal(r.current, 0);
  assert.equal(r.longest, 0);
});
