"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { CheckIcon, ChevronRightIcon, MinusIcon, PlusIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { cn } from "@/components/ui/cn";
import { Toast, useToast } from "@/components/ui/toast";
import { todayIn } from "@/lib/dates";
import { formatKg } from "@/lib/format";
import { buzz } from "@/lib/haptics";
import { scheduleRestAlert } from "@/lib/pwa";
import { tickClock } from "@/features/local/local-gate";
import { dispatch, onRejected } from "@/features/local/store";
import type { SetRow, TodayExercise } from "@/features/local/types";
import { useKeyedDebounce } from "./use-debounced-callback";
import { useWakeLock } from "./use-wake-lock";

const MAX_SETS = 20;
/** Weight step for the − / + buttons. */
const STEP_KG = 2.5;
/** Rest between sets, started by each tick. */
const REST_SECONDS = 90;
type Rest = { id: number; endsAt: number; total: number };
/** Only called from tap handlers. */
const newRest = (): Rest => {
  const now = Date.now();
  return { id: now, endsAt: now + REST_SECONDS * 1000, total: REST_SECONDS * 1000 };
};

/** "82,5" or "82.5" → 82.5; empty → null; invalid → NaN */
function parseWeight(value: string): number | null {
  const v = value.trim().replace(",", ".");
  if (v === "") return null;
  return Number(v);
}

function validWeight(n: number | null): n is number {
  return n !== null && Number.isFinite(n) && n >= 0 && n <= 1000;
}

/** "10" → 10; empty → null; invalid → NaN */
function parseReps(value: string): number | null {
  const v = value.trim();
  if (v === "") return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 100 ? n : NaN;
}

/** Sets ready to save, or the first problem to show. Empty weights count as 0 kg. */
function toPayload(sets: SetRow[]): { ok: true; sets: { weightKg: number; reps: number | null; done: boolean }[] } | { ok: false; error: string } {
  const out = [];
  for (const [i, s] of sets.entries()) {
    const w = parseWeight(s.weight);
    const weightKg = w === null ? 0 : w;
    if (!validWeight(weightKg)) return { ok: false, error: `Set ${i + 1}: enter a weight between 0 and 1000 kg` };
    const reps = parseReps(s.reps);
    if (Number.isNaN(reps)) return { ok: false, error: `Set ${i + 1}: reps must be a whole number from 1 to 100` };
    out.push({ weightKg, reps, done: s.done });
  }
  return { ok: true, sets: out };
}

/** Wait for the keyboard to finish opening, then keep the field in view. */
function keepInView(el: HTMLElement) {
  setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 300);
}

const allDone = (sets: SetRow[]) => sets.length > 0 && sets.every((s) => s.done);
const isPr = (sets: SetRow[], bestKg: number | null) => bestKg !== null && sets.some((s) => s.done && (parseWeight(s.weight) ?? 0) > bestKg);

type Props = {
  date: string;
  timezone: string;
  title: string;
  initial: TodayExercise[];
  initiallyFinished: boolean;
  nextStreak: number;
  /** Editing a past day: no rest timer, Finish bar, screen wake lock or new-day reload. */
  past?: boolean;
};

export function TodayWorkout({ date, timezone, title, initial, initiallyFinished, nextStreak, past = false }: Props) {
  const [rows, setRows] = useState(initial);
  useEffect(() => {
    latestRows.current = rows;
  }, [rows]);
  const [finished, setFinished] = useState(initiallyFinished);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  // A finished workout folds into a summary, so the rest of Home is in reach; the sets stay one tap away.
  const [expanded, setExpanded] = useState(false);
  /** Rest countdown after a tick. */
  const [rest, setRest] = useState<Rest | null>(null);
  // Phone locked or in another app: the service worker sends "Rest over" (if alerts are on in Profile).
  const restEnd = rest?.endsAt ?? null;
  useEffect(() => {
    if (restEnd === null) return;
    void scheduleRestAlert(restEnd);
    return () => {
      // Skipped, unticked or +30s: drop this alert (+30s schedules a new one).
      if (Date.now() < restEnd - 1000) void scheduleRestAlert(null);
    };
  }, [restEnd]);
  const { toast, show, dismiss } = useToast();
  // The latest rows, for a toast's Undo that runs after later edits.
  const latestRows = useRef<TodayExercise[]>([]);

  // Next keeps recently visited pages alive, so coming back to Home reuses this
  // component with fresh server data in `initial` (e.g. an exercise just added
  // on the Routine page). Rows typed in or ticked on this screen keep their
  // local values; every other row takes the server's.
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const [prevInitial, setPrevInitial] = useState(initial);
  if (initial !== prevInitial) {
    setPrevInitial(initial);
    setRows((current) => {
      const local = new Map(current.map((r) => [r.id, r]));
      return initial.map((fresh) => {
        const mine = local.get(fresh.id);
        return mine && touched.has(fresh.id) ? { ...fresh, sets: mine.sets, isNewPr: mine.isNewPr } : fresh;
      });
    });
    // Includes an unsent Finish from this phone; un-finished elsewhere shows too.
    setFinished(initiallyFinished);
  }

  // The server refused a change for this day (not a lost connection; the app
  // says so): the store loads the server's version, which this row takes again.
  useEffect(
    () =>
      onRejected(({ op }) => {
        if ((op.t !== "sets" && op.t !== "finish") || op.date !== date) return;
        if (op.t === "sets") {
          setTouched((prev) => {
            const next = new Set(prev);
            next.delete(op.exerciseId);
            return next;
          });
        } else setFinished(false);
      }),
    [date],
  );

  // Keep the screen on between sets while there's a workout to log.
  useWakeLock(!finished && !past);

  const doneCount = rows.filter((r) => allDone(r.sets)).length;
  const nextId = rows.find((r) => !allDone(r.sets))?.id;

  /** Saved on the phone right away, then sent (see features/local/store — survives no signal). */
  function save(exerciseId: string, sets: SetRow[], refresh: boolean) {
    const payload = toPayload(sets);
    if (!payload.ok) {
      show({ title: "Not saved", text: payload.error, tone: "error" });
      return;
    }
    dispatch({ t: "sets", date, exerciseId, sets: payload.sets, refresh });
  }

  // Latest rows for the debounced save, which runs after renders.
  const rowsRef = useRef(rows);
  useEffect(() => {
    rowsRef.current = rows;
  });

  // Typing is saved ~0.7 s after the last keystroke (per exercise).
  const draft = useKeyedDebounce((exerciseId: string) => {
    const row = rowsRef.current.find((r) => r.id === exerciseId);
    if (row) save(row.id, row.sets, false);
  }, 700);

  const celebrated = useRef(new Set(initial.filter((r) => r.isNewPr).map((r) => r.id)));

  /** Apply new sets to a row locally, then save (now for ticks/adds/removes, debounced for typing). */
  function changeSets(row: TodayExercise, sets: SetRow[], mode: "now" | "typing") {
    const isNewPr = isPr(sets, row.bestKg);
    const next = { ...row, sets, isNewPr };
    setRows((prev) => prev.map((r) => (r.id === row.id ? next : r)));
    setTouched((prev) => (prev.has(row.id) ? prev : new Set(prev).add(row.id)));
    const tickChanged = sets.some((s, i) => s.done !== row.sets[i]?.done) || sets.length !== row.sets.length;
    // Celebrate once per exercise, on a tick, not while a weight is being typed.
    if (mode === "now" && tickChanged && isNewPr && !celebrated.current.has(row.id)) {
      celebrated.current.add(row.id);
      const top = Math.max(...sets.filter((s) => s.done).map((s) => parseWeight(s.weight) ?? 0));
      show({ title: "New personal best", text: `${row.name} · ${formatKg(top)} kg` });
    }
    if (mode === "typing") {
      draft.schedule(row.id);
      return;
    }
    draft.cancel(row.id);
    if (tickChanged) buzz();
    save(row.id, sets, tickChanged);
  }

  function checkNewDay() {
    if (past || todayIn(timezone) === date) return false;
    show({ title: "It's a new day", text: "Loading today's workout…" });
    tickClock(); // Home re-renders for today (this list is keyed by date)
    return true;
  }

  /** No weight typed yet: open the row and put the cursor in the weight box. */
  function askWeight(row: TodayExercise, i: number) {
    show({ title: "Enter the weight first", text: "Type 0 for bodyweight exercises", tone: "error" });
    // Rendered right away so focusing still counts as part of the tap (iOS only
    // opens the keyboard for focus that happens during a tap).
    flushSync(() => setOpen((prev) => new Set(prev).add(row.id)));
    document.getElementById(`w-${row.id}-${i}`)?.focus();
  }

  /** After a tick: rest timer (unless the workout is done), and move on to the next exercise once this one is done. */
  function afterTick(row: TodayExercise, sets: SetRow[], advance: boolean) {
    const workoutDone = rows.every((r) => allDone(r.id === row.id ? sets : r.sets));
    if (workoutDone) {
      setRest(null);
      return;
    }
    if (!past) setRest(newRest());
    if (!advance || !allDone(sets)) return;
    const at = rows.findIndex((r) => r.id === row.id);
    const next = [...rows.slice(at + 1), ...rows.slice(0, at)].find((r) => !allDone(r.sets));
    if (!next) return;
    setOpen((prev) => {
      const n = new Set(prev);
      n.delete(row.id);
      n.add(next.id);
      return n;
    });
    setTimeout(() => document.getElementById(`row-${next.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 80);
  }

  /** The big circle: tick every set (at the pre-filled values), or untick all if all are done. */
  function quickTick(row: TodayExercise) {
    if (checkNewDay()) return;
    const done = !allDone(row.sets);
    if (done) {
      // A blank weight would be saved as 0 kg without anyone meaning it.
      const blank = row.sets.findIndex((s) => !s.done && s.weight.trim() === "");
      if (blank !== -1) return askWeight(row, blank);
    }
    const sets = row.sets.map((s) => ({ ...s, done }));
    changeSets(row, sets, "now");
    if (done) afterTick(row, sets, false);
  }

  function tickSet(row: TodayExercise, i: number) {
    if (checkNewDay()) return;
    const set = row.sets[i]!;
    if (!set.done && set.weight.trim() === "") return askWeight(row, i);
    const sets = row.sets.map((s, j) => (j === i ? { ...s, done: !s.done } : s));
    changeSets(row, sets, "now");
    if (!set.done) afterTick(row, sets, true);
  }

  /** − / + buttons: 2.5 kg steps, from 0 if blank. */
  function stepWeight(row: TodayExercise, i: number, delta: number) {
    const current = parseWeight(row.sets[i]!.weight);
    const base = current !== null && Number.isFinite(current) ? current : 0;
    const next = Math.min(1000, Math.max(0, Math.round((base + delta) * 100) / 100));
    buzz(8);
    editSet(row, i, { weight: String(next) });
  }

  function editSet(row: TodayExercise, i: number, patch: Partial<SetRow>) {
    if (checkNewDay()) return;
    changeSets(
      row,
      row.sets.map((s, j) => (j === i ? { ...s, ...patch } : s)),
      "typing",
    );
  }

  /**
   * Typing a set's weight or reps also changes the later sets that matched it
   * when the field was entered (and aren't ticked), so a new working weight is
   * typed once, not per set. Decided on entering the field, so a set that only
   * matches a half-typed value never follows; a cleared field changes only itself.
   */
  const following = useRef<{ rowId: string; i: number; field: "weight" | "reps"; sets: number[] } | null>(null);
  function startTyping(row: TodayExercise, i: number, field: "weight" | "reps") {
    const set = row.sets[i]!;
    const sets = set.done ? [] : row.sets.flatMap((s, j) => (j > i && !s.done && s[field] === set[field] ? [j] : []));
    following.current = { rowId: row.id, i, field, sets };
  }
  function typeSet(row: TodayExercise, i: number, field: "weight" | "reps", value: string) {
    if (checkNewDay()) return;
    const f = following.current;
    const also = f && f.rowId === row.id && f.i === i && f.field === field && value !== "" ? f.sets : [];
    changeSets(
      row,
      row.sets.map((s, j) => (j === i || (also.includes(j) && !s.done) ? { ...s, [field]: value } : s)),
      "typing",
    );
  }

  /** Every set not ticked yet takes the best weight (reps stay); Undo puts them back. */
  function fillBest(row: TodayExercise) {
    if (row.bestKg === null || checkNewDay()) return;
    const weight = String(row.bestKg);
    const before = row.sets.map((s) => s.weight);
    buzz(8);
    changeSets(
      row,
      row.sets.map((s) => (s.done ? s : { ...s, weight })),
      "now",
    );
    show({
      title: `${formatKg(row.bestKg)} kg on every set left`,
      text: row.name,
      action: {
        label: "Undo",
        // Sets still showing the filled weight (and not ticked since) get theirs back.
        onClick: () => {
          const now = latestRows.current.find((r) => r.id === row.id);
          if (!now) return;
          changeSets(
            now,
            now.sets.map((s, j) => (!s.done && s.weight === weight && before[j] !== undefined ? { ...s, weight: before[j]! } : s)),
            "now",
          );
        },
      },
    });
  }

  function addSet(row: TodayExercise) {
    if (row.sets.length >= MAX_SETS || checkNewDay()) return;
    const last = row.sets.at(-1);
    changeSets(row, [...row.sets, { weight: last?.weight ?? "", reps: last?.reps ?? "", done: false }], "now");
  }

  function removeSet(row: TodayExercise) {
    if (row.sets.length <= 1 || checkNewDay()) return;
    changeSets(row, row.sets.slice(0, -1), "now");
  }

  const toggleOpen = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  /** Works offline too: saved on the phone and sent with (after) the sets. */
  function finish() {
    if (checkNewDay()) return;
    dispatch({ t: "finish", date, title, at: new Date().toISOString() });
    setFinished(true);
    setRest(null);
    buzz([20, 60, 20]);
    show({ title: "Workout saved", text: `Streak: ${nextStreak} ${nextStreak === 1 ? "day" : "days"}` });
  }

  const anySetDone = rows.some((r) => r.sets.some((s) => s.done));
  const sticky = anySetDone && !finished && !past;

  function endRest(skipped: boolean) {
    setRest(null);
    if (skipped) return;
    buzz([200, 100, 200]);
    show({ title: "Rest over", text: "Time for the next set", tone: "done" });
  }
  const pct = rows.length ? Math.round((doneCount / rows.length) * 100) : 0;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="today-h" className="text-lg font-semibold sm:text-xl">
            {past ? "Logged sets" : "Today’s workout"}
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            {title} · {rows.length} {rows.length === 1 ? "exercise" : "exercises"}
          </p>
        </div>
        <p className="font-display text-[28px] tabular-nums" aria-live="polite">
          {doneCount}
          <span className="text-lg text-muted"> / {rows.length} done</span>
        </p>
      </div>
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-text/9" aria-hidden="true">
        <div className="h-full bg-accent shadow-[0_0_12px_var(--color-accent)] transition-[width] duration-500 ease-out-expo" style={{ width: `${pct}%` }} />
      </div>

      {finished && !past && !expanded ? (
        <FinishedSummary rows={rows} onShow={() => setExpanded(true)} />
      ) : (
        <>
          <ul className="mt-5 border-t border-line">
            {rows.map((row) => {
              const complete = allDone(row.sets);
              const setsDone = row.sets.filter((s) => s.done).length;
              const isOpen = open.has(row.id);
              return (
                <li
                  key={row.id}
                  id={`row-${row.id}`}
                  className={cn("border-b border-line py-3", row.id === nextId && "bg-linear-to-r from-accent/8 to-transparent to-70%")}
                >
                  <div className="grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-x-3.5">
                    <button
                      type="button"
                      onClick={() => quickTick(row)}
                      aria-pressed={complete}
                      aria-label={`${complete ? "Mark not done" : "Mark all sets done"}: ${row.name}`}
                      className={cn(
                        "grid size-11 place-items-center rounded-full border-[1.5px] transition-all duration-200 active:scale-95",
                        complete
                          ? "border-accent bg-accent text-on-accent"
                          : setsDone > 0
                            ? "border-accent text-accent"
                            : "border-line-strong text-transparent hover:border-accent hover:text-accent/55",
                      )}
                    >
                      <CheckIcon size={20} />
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleOpen(row.id)}
                      aria-expanded={isOpen}
                      aria-controls={`sets-${row.id}`}
                      className="min-w-0 text-left"
                    >
                      <span
                        className={cn(
                          "flex flex-wrap items-center gap-2 text-base font-semibold wrap-anywhere",
                          complete && "text-muted line-through decoration-muted/50",
                        )}
                      >
                        {row.name}
                        {row.isNewPr && <Chip tone="accent">New PR</Chip>}
                      </span>
                      <span className="mt-0.5 block text-[13px] text-muted">
                        {row.target}
                        {/* 0 kg is bodyweight (or a blank that was saved), not a number worth showing */}
                        {row.lastKg !== null && row.lastKg > 0 && <> · Last {formatKg(row.lastKg)} kg</>}
                        {row.bestKg !== null && row.bestKg > 0 && <> · Best {formatKg(row.bestKg)} kg</>}
                      </span>
                      {!isOpen && <span className="mt-0.5 block truncate font-mono text-[12px] text-muted/80">{summary(row.sets)}</span>}
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleOpen(row.id)}
                      aria-label={`${isOpen ? "Hide" : "Show"} sets for ${row.name}`}
                      className="flex h-11 items-center gap-1.5 pl-2 text-[13px] text-muted hover:text-text"
                    >
                      <span className="tabular-nums">
                        <span className={cn("font-semibold", setsDone > 0 && "text-text")}>{setsDone}</span>/{row.sets.length}
                      </span>
                      <ChevronRightIcon size={16} className={cn("transition-transform", isOpen && "rotate-90")} />
                    </button>
                  </div>

                  {isOpen && (
                    <div id={`sets-${row.id}`} className="mt-3 flex flex-col gap-2 sm:ml-[58px]">
                      {row.sets.map((s, i) => (
                        <div key={i} className={cn("flex items-center gap-1 min-[360px]:gap-1.5 sm:gap-2", s.done && "opacity-70")}>
                          <span className="w-5 shrink-0 text-center font-mono text-[12px] text-muted sm:w-11 sm:text-left">
                            <span className="max-sm:sr-only">Set </span>
                            {i + 1}
                          </span>
                          <div className="flex h-11 min-w-0 flex-1 items-center rounded-[3px] border border-line-strong bg-bg/60 focus-within:border-accent sm:max-w-64">
                            <button
                              type="button"
                              onClick={() => stepWeight(row, i, -STEP_KG)}
                              aria-label={`${row.name} set ${i + 1}: ${STEP_KG} kg less`}
                              className="grid h-full w-10 shrink-0 place-items-center rounded-l-[3px] border-r border-line bg-text/4 text-text transition-colors min-[360px]:w-11 active:bg-accent/20 active:text-accent"
                            >
                              <MinusIcon size={18} />
                            </button>
                            <label className="flex h-full min-w-0 flex-1 items-center">
                              <span className="sr-only">
                                {row.name} set {i + 1} weight in kilograms
                              </span>
                              <input
                                id={`w-${row.id}-${i}`}
                                type="text"
                                inputMode="decimal"
                                enterKeyHint="next"
                                autoComplete="off"
                                value={s.weight}
                                placeholder="–"
                                onChange={(e) => typeSet(row, i, "weight", e.target.value)}
                                onFocus={(e) => {
                                  e.target.select();
                                  keepInView(e.target);
                                  startTyping(row, i, "weight");
                                }}
                                onKeyDown={(e) => {
                                  if (e.key !== "Enter") return;
                                  e.preventDefault();
                                  document.getElementById(`r-${row.id}-${i}`)?.focus();
                                }}
                                className="h-full w-full min-w-0 bg-transparent px-1 text-right font-display text-base tabular-nums min-[360px]:text-lg [font-variation-settings:'wdth'_110] placeholder:text-muted/50 focus:outline-none"
                              />
                              <span className="pr-1.5 font-mono text-xs text-muted max-[359px]:hidden">kg</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => stepWeight(row, i, STEP_KG)}
                              aria-label={`${row.name} set ${i + 1}: ${STEP_KG} kg more`}
                              className="grid h-full w-10 shrink-0 place-items-center rounded-r-[3px] border-l border-line bg-text/4 text-text transition-colors min-[360px]:w-11 active:bg-accent/20 active:text-accent"
                            >
                              <PlusIcon size={18} />
                            </button>
                          </div>
                          <span className="text-muted max-sm:hidden" aria-hidden="true">
                            ×
                          </span>
                          <label className="flex h-11 w-[52px] shrink-0 items-center rounded-[3px] min-[360px]:w-[60px] sm:w-[68px] border border-line-strong bg-bg/60 focus-within:border-accent">
                            <span className="sr-only">
                              {row.name} set {i + 1} reps
                            </span>
                            <input
                              id={`r-${row.id}-${i}`}
                              type="text"
                              inputMode="numeric"
                              enterKeyHint={i < row.sets.length - 1 ? "next" : "done"}
                              autoComplete="off"
                              value={s.reps}
                              placeholder={row.repMin === row.repMax ? String(row.repMax) : `${row.repMin}–${row.repMax}`}
                              onChange={(e) => typeSet(row, i, "reps", e.target.value.replace(/[^0-9]/g, ""))}
                              onFocus={(e) => {
                                e.target.select();
                                keepInView(e.target);
                                startTyping(row, i, "reps");
                              }}
                              onKeyDown={(e) => {
                                if (e.key !== "Enter") return;
                                e.preventDefault();
                                // Next set's weight, or close the keyboard after the last set.
                                const next = document.getElementById(`w-${row.id}-${i + 1}`);
                                if (next) next.focus();
                                else e.currentTarget.blur();
                              }}
                              className="h-full w-full min-w-0 bg-transparent px-2 text-center font-display text-lg tabular-nums placeholder:text-[13px] placeholder:text-muted/70 focus:outline-none"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => tickSet(row, i)}
                            aria-pressed={s.done}
                            aria-label={`${s.done ? "Mark not done" : "Mark done"}: ${row.name} set ${i + 1}`}
                            className={cn(
                              "grid size-11 shrink-0 place-items-center rounded-[3px] border-[1.5px] transition-colors active:scale-95",
                              s.done ? "border-accent bg-accent text-on-accent" : "border-line-strong text-muted hover:border-accent hover:text-accent",
                            )}
                          >
                            <CheckIcon size={18} />
                          </button>
                        </div>
                      ))}
                      <div className="flex flex-wrap gap-2 pt-1">
                        {/* One tap to start every set left at your best (PR) weight. */}
                        {row.bestKg !== null && row.bestKg > 0 && row.sets.some((s) => !s.done && parseWeight(s.weight) !== row.bestKg) && (
                          <Button variant="ghost" onClick={() => fillBest(row)} className="min-h-11 px-3 text-[13px]">
                            Use best · {formatKg(row.bestKg)} kg
                          </Button>
                        )}
                        <Button variant="ghost" onClick={() => addSet(row)} disabled={row.sets.length >= MAX_SETS} className="min-h-11 px-3 text-[13px]">
                          <PlusIcon size={14} /> Add set
                        </Button>
                        <Button variant="ghost" onClick={() => removeSet(row)} disabled={row.sets.length <= 1} className="min-h-11 px-3 text-[13px]">
                          <MinusIcon size={14} /> Remove last
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <p className="mt-4 text-[13px] text-muted">
            {past
              ? "Tap an exercise to fix its sets, weights and ticks. Changes save automatically and update your streak and records."
              : "Tap an exercise to log each set, or the circle to tick them all. Everything saves automatically."}
          </p>
        </>
      )}

      {/* Once a set is ticked, the bar stays in reach at the bottom of the screen
          (above the tab bar on phones) until the workout is finished. It steps
          back into the page while the keyboard is open, so it can't cover a field. */}
      {!past && (
        <div className={cn("z-20 mt-3", sticky && "sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] max-sm:-mx-3 keyboard:static md:bottom-4")}>
          <div
            className={cn(
              "relative flex min-h-16 items-center gap-2 overflow-hidden",
              sticky && "rounded border border-line-strong bg-surface-solid/95 py-2 pr-2 pl-3.5 shadow-[0_12px_40px_-12px_rgb(0_0_0/0.9)]",
            )}
          >
            {rest !== null && sticky ? (
              <>
                <RestTimer
                  key={rest.id}
                  endsAt={rest.endsAt}
                  total={rest.total}
                  onAdd={() => setRest((r) => r && { ...r, endsAt: r.endsAt + 30_000, total: r.total + 30_000 })}
                  onEnd={endRest}
                />
                {/* Finishing early is always one tap away, even mid-rest. */}
                <Button onClick={finish} className="min-h-11 shrink-0 px-3 text-[13px]">
                  Finish
                </Button>
              </>
            ) : (
              <>
                {sticky && (
                  <p className="min-w-0 flex-1 truncate text-sm text-muted tabular-nums">
                    <span className="font-semibold text-text">{doneCount}</span> / {rows.length} exercises done
                  </p>
                )}
                <Button onClick={finish} disabled={finished || !anySetDone} className={sticky ? "shrink-0" : "w-full sm:ml-auto sm:w-auto"}>
                  {finished ? "Workout saved ✓" : "Finish workout"}
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      <Toast toast={toast} onDismiss={dismiss} raised={sticky} />
    </>
  );
}

/** "60×10 · 60×9 · 62.5×8" for the folded row. */
function summary(sets: SetRow[]): string {
  return sets
    .map((s) => {
      const raw = s.weight.trim();
      const reps = s.reps.trim();
      // 0 kg is bodyweight: "BW × 20", not "0×20".
      if (parseWeight(raw) === 0) return reps ? `BW×${reps}` : "BW";
      const w = raw === "" ? "–" : raw;
      return reps ? `${w}×${reps}` : `${w} kg`;
    })
    .join(" · ");
}

/** A finished workout at a glance: exercises, sets, records — and the full list a tap away. */
function FinishedSummary({ rows, onShow }: { rows: TodayExercise[]; onShow: () => void }) {
  const sets = rows.reduce((n, r) => n + r.sets.filter((s) => s.done).length, 0);
  const prs = rows.filter((r) => r.isNewPr);
  return (
    <div className="mt-5 flex flex-col gap-4 border-t border-line pt-4">
      <dl className="grid grid-cols-3 gap-3">
        <Stat label="Exercises" value={`${rows.filter((r) => allDone(r.sets)).length}/${rows.length}`} />
        <Stat label="Sets" value={String(sets)} />
        <Stat label="New PRs" value={String(prs.length)} accent={prs.length > 0} />
      </dl>
      {prs.length > 0 && <p className="text-sm text-muted">{prs.map((r) => r.name).join(", ")}</p>}
      <Button variant="ghost" onClick={onShow} className="self-start">
        Show exercises
      </Button>
    </div>
  );
}

function Stat({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div>
      <dt className="label">{label}</dt>
      <dd className={cn("mt-1 font-display text-2xl tabular-nums", accent && "text-accent")}>{value}</dd>
    </div>
  );
}

/** "Rest 1:24" with a draining bar, +30 s and Skip. Counts from a fixed end time, so it stays right after the phone sleeps. */
function RestTimer({ endsAt, total, onAdd, onEnd }: { endsAt: number; total: number; onAdd: () => void; onEnd: (skipped: boolean) => void }) {
  const [now, setNow] = useState(() => Date.now());
  const onEndRef = useRef(onEnd);
  const ended = useRef(false);
  useEffect(() => {
    onEndRef.current = onEnd;
  });
  useEffect(() => {
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (t >= endsAt && !ended.current) {
        ended.current = true;
        onEndRef.current(false);
      }
    };
    const timer = setInterval(tick, 250);
    // Coming back to the app: update straight away rather than on the next tick.
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [endsAt]);

  const left = Math.max(0, Math.ceil((endsAt - now) / 1000));
  const share = Math.min(1, Math.max(0, (endsAt - now) / total));
  return (
    <>
      <span
        className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-accent transition-transform duration-300 ease-linear"
        style={{ transform: `scaleX(${share})` }}
      />
      {/* Label above the time keeps the row narrow enough for a 320 px phone. */}
      <p className="flex min-w-0 flex-1 flex-col" role="timer" aria-label={`Rest, ${left} seconds left`}>
        <span className="label leading-none text-accent!">Rest</span>
        <span className="mt-1 font-display text-2xl leading-none tabular-nums">
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
        </span>
      </p>
      <button
        type="button"
        onClick={onAdd}
        className="h-11 shrink-0 rounded-[3px] border border-line-strong px-2.5 text-[13px] font-semibold transition-transform active:scale-95"
      >
        +30s
      </button>
      <button type="button" onClick={() => onEnd(true)} className="h-11 shrink-0 px-2 text-[13px] text-muted transition-transform active:scale-95">
        Skip
      </button>
    </>
  );
}
