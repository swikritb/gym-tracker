"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckIcon, ChevronRightIcon, MinusIcon, PlusIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { cn } from "@/components/ui/cn";
import { Toast, useToast } from "@/components/ui/toast";
import { todayIn } from "@/lib/dates";
import { formatKg } from "@/lib/format";
import { buzz } from "@/lib/haptics";
import { callAction, OFFLINE_MESSAGE } from "@/lib/network";
import { useOnline } from "@/lib/use-online";
import type { SetRow, TodayExercise } from "@/features/dashboard/data";
import { finishWorkout } from "./actions";
import { EMPTY, onRejected, queueSave, startSync, useUnsynced, type SetPayload, type Unsynced } from "./sync";
import { useKeyedDebounce } from "./use-debounced-callback";
import { useWakeLock } from "./use-wake-lock";

const MAX_SETS = 20;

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

const fromPayload = (sets: SetPayload[]): SetRow[] =>
  sets.map((s) => ({ weight: String(s.weightKg), reps: s.reps === null ? "" : String(s.reps), done: s.done }));

/** Wait for the keyboard to finish opening, then keep the field in view. */
function keepInView(el: HTMLElement) {
  setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 300);
}

const allDone = (sets: SetRow[]) => sets.length > 0 && sets.every((s) => s.done);
const isPr = (sets: SetRow[], bestKg: number | null) => bestKg !== null && sets.some((s) => s.done && (parseWeight(s.weight) ?? 0) > bestKg);

type Props = {
  userId: string;
  date: string;
  timezone: string;
  title: string;
  initial: TodayExercise[];
  initiallyFinished: boolean;
  nextStreak: number;
};

export function TodayWorkout({ userId, date, timezone, title, initial, initiallyFinished, nextStreak }: Props) {
  const [rows, setRows] = useState(initial);
  const [finished, setFinished] = useState(initiallyFinished);
  const [finishing, setFinishing] = useState(false);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const { toast, show, dismiss } = useToast();
  const router = useRouter();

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
    if (initiallyFinished) setFinished(true);
  }

  // Sets saved on this phone but not yet on the server (e.g. no signal, then
  // the app was closed) win over the server's copy until they're sent.
  const unsynced = useUnsynced();
  // Starts empty so a fresh mount (e.g. picking the same rest-day workout again) adopts them too.
  const [seenUnsynced, setSeenUnsynced] = useState<Unsynced[]>(EMPTY);
  if (unsynced !== seenUnsynced) {
    setSeenUnsynced(unsynced);
    const waiting = new Map(unsynced.filter((u) => u.date === date && !touched.has(u.exerciseId)).map((u) => [u.exerciseId, u.sets]));
    if (waiting.size) {
      setRows((current) =>
        current.map((r) => {
          const queued = waiting.get(r.id);
          if (!queued) return r;
          const sets = fromPayload(queued);
          return { ...r, sets, isNewPr: isPr(sets, r.bestKg) };
        }),
      );
      setTouched((prev) => new Set([...prev, ...waiting.keys()]));
    }
  }
  const unsyncedToday = unsynced.some((u) => u.date === date);
  const online = useOnline();

  // The server refused a save (not a lost connection): say so and reload what's stored.
  useEffect(
    () =>
      onRejected(({ exerciseId, error }) => {
        setTouched((prev) => {
          const next = new Set(prev);
          next.delete(exerciseId);
          return next;
        });
        show({ title: "Not saved", text: error, tone: "error" });
        router.refresh();
      }),
    [show, router],
  );

  // Keep the screen on between sets while there's a workout to log.
  useWakeLock(!finished);

  // An installed app can stay open past midnight. When it comes back into view
  // on a new day, reload the data; the dashboard remounts this component (keyed
  // by date), so yesterday's rows are never logged against today.
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible" && todayIn(timezone) !== date) router.refresh();
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [date, timezone, router]);

  const doneCount = rows.filter((r) => allDone(r.sets)).length;
  const nextId = rows.find((r) => !allDone(r.sets))?.id;

  /** Saved on the phone right away, then sent (see ./sync — survives no signal). */
  function save(exerciseId: string, sets: SetRow[], refresh: boolean) {
    const payload = toPayload(sets);
    if (!payload.ok) {
      show({ title: "Not saved", text: payload.error, tone: "error" });
      return;
    }
    queueSave(date, exerciseId, payload.sets, refresh);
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
    if (todayIn(timezone) === date) return false;
    show({ title: "It's a new day", text: "Loading today's workout…" });
    router.refresh();
    return true;
  }

  /** The big circle: tick every set (at the pre-filled values), or untick all if all are done. */
  function quickTick(row: TodayExercise) {
    if (checkNewDay()) return;
    const done = !allDone(row.sets);
    changeSets(
      row,
      row.sets.map((s) => ({ ...s, done, weight: s.weight.trim() === "" ? "0" : s.weight })),
      "now",
    );
  }

  function tickSet(row: TodayExercise, i: number) {
    if (checkNewDay()) return;
    changeSets(
      row,
      row.sets.map((s, j) => (j === i ? { ...s, done: !s.done, weight: s.weight.trim() === "" ? "0" : s.weight } : s)),
      "now",
    );
  }

  function editSet(row: TodayExercise, i: number, patch: Partial<SetRow>) {
    if (checkNewDay()) return;
    changeSets(
      row,
      row.sets.map((s, j) => (j === i ? { ...s, ...patch } : s)),
      "typing",
    );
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

  async function finish() {
    if (!online) return show({ title: "You're offline", text: "Finish when you're back online.", tone: "error" });
    if (unsyncedToday) {
      startSync(userId);
      return show({ title: "Still saving", text: "Your sets are being saved. Try again in a moment.", tone: "error" });
    }
    setFinishing(true);
    const res = await callAction(() => finishWorkout({ date, title }), { ok: false, error: OFFLINE_MESSAGE } as const);
    setFinishing(false);
    if (res.ok) {
      setFinished(true);
      buzz([20, 60, 20]);
      show({ title: "Workout saved", text: `Streak: ${nextStreak} ${nextStreak === 1 ? "day" : "days"}` });
    } else {
      show({ title: "Not saved", text: res.error, tone: "error" });
    }
  }

  const anySetDone = rows.some((r) => r.sets.some((s) => s.done));
  const pct = rows.length ? Math.round((doneCount / rows.length) * 100) : 0;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="today-h" className="text-lg font-semibold sm:text-xl">
            Today’s workout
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

      <ul className="mt-5 border-t border-line">
        {rows.map((row) => {
          const complete = allDone(row.sets);
          const setsDone = row.sets.filter((s) => s.done).length;
          const isOpen = open.has(row.id);
          return (
            <li key={row.id} className={cn("border-b border-line py-3", row.id === nextId && "bg-linear-to-r from-accent/8 to-transparent to-70%")}>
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

                <button type="button" onClick={() => toggleOpen(row.id)} aria-expanded={isOpen} aria-controls={`sets-${row.id}`} className="min-w-0 text-left">
                  <span className={cn("flex flex-wrap items-center gap-2 text-base font-semibold", complete && "text-muted line-through decoration-muted/50")}>
                    {row.name}
                    {row.isNewPr && <Chip tone="accent">New PR</Chip>}
                  </span>
                  <span className="mt-0.5 block text-[13px] text-muted">
                    {row.target}
                    {row.lastKg !== null && <> · Last {formatKg(row.lastKg)} kg</>}
                    {row.bestKg !== null && <> · Best {formatKg(row.bestKg)} kg</>}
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
                <div id={`sets-${row.id}`} className="mt-3 ml-[58px] flex flex-col gap-2">
                  {row.sets.map((s, i) => (
                    <div key={i} className={cn("flex items-center gap-2", s.done && "opacity-70")}>
                      <span className="w-11 shrink-0 font-mono text-[12px] text-muted">Set {i + 1}</span>
                      <label className="flex h-11 min-w-0 flex-1 items-center rounded-[3px] border border-line-strong bg-bg/60 focus-within:border-accent">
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
                          placeholder="0"
                          onChange={(e) => editSet(row, i, { weight: e.target.value })}
                          onFocus={(e) => {
                            e.target.select();
                            keepInView(e.target);
                          }}
                          onKeyDown={(e) => {
                            if (e.key !== "Enter") return;
                            e.preventDefault();
                            document.getElementById(`r-${row.id}-${i}`)?.focus();
                          }}
                          className="h-full w-full min-w-0 bg-transparent px-2.5 text-right font-display text-lg tabular-nums [font-variation-settings:'wdth'_110] focus:outline-none"
                        />
                        <span className="pr-2.5 font-mono text-xs text-muted">kg</span>
                      </label>
                      <span className="text-muted" aria-hidden="true">
                        ×
                      </span>
                      <label className="flex h-11 w-[68px] shrink-0 items-center rounded-[3px] border border-line-strong bg-bg/60 focus-within:border-accent">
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
                          onChange={(e) => editSet(row, i, { reps: e.target.value.replace(/[^0-9]/g, "") })}
                          onFocus={(e) => {
                            e.target.select();
                            keepInView(e.target);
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
                  <div className="flex gap-2 pt-1">
                    <Button variant="ghost" onClick={() => addSet(row)} disabled={row.sets.length >= MAX_SETS} className="min-h-10 px-3 text-[13px]">
                      <PlusIcon size={14} /> Add set
                    </Button>
                    <Button variant="ghost" onClick={() => removeSet(row)} disabled={row.sets.length <= 1} className="min-h-10 px-3 text-[13px]">
                      <MinusIcon size={14} /> Remove last
                    </Button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[13px] text-muted">Tap an exercise to log each set, or the circle to tick them all. Everything saves automatically.</p>
        <Button onClick={() => void finish()} disabled={finished || finishing || !anySetDone} className="w-full sm:w-auto">
          {finished ? "Workout saved ✓" : finishing ? "Saving…" : !online ? "Finish when back online" : "Finish workout"}
        </Button>
      </div>

      <Toast toast={toast} onDismiss={dismiss} />
    </>
  );
}

/** "60×10 · 60×9 · 62.5×8" for the folded row. */
function summary(sets: SetRow[]): string {
  return sets
    .map((s) => {
      const w = s.weight.trim() === "" ? "–" : s.weight.trim();
      return s.reps.trim() ? `${w}×${s.reps.trim()}` : `${w} kg`;
    })
    .join(" · ");
}
