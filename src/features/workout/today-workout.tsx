"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckIcon, MinusIcon, PlusIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { cn } from "@/components/ui/cn";
import { Toast, useToast } from "@/components/ui/toast";
import { todayIn } from "@/lib/dates";
import { formatKg } from "@/lib/format";
import type { TodayExercise } from "@/features/dashboard/data";
import { finishWorkout, saveExerciseLog, saveWeightDraft } from "./actions";
import { useKeyedDebounce } from "./use-debounced-callback";

const STEP_KG = 2.5;

/** "82,5" or "82.5" → 82.5; empty → null; invalid → NaN */
function parseWeight(value: string): number | null {
  const v = value.trim().replace(",", ".");
  if (v === "") return null;
  return Number(v);
}

function validWeight(n: number | null): n is number {
  return n !== null && Number.isFinite(n) && n >= 0 && n <= 1000;
}

type Props = {
  date: string;
  timezone: string;
  title: string;
  initial: TodayExercise[];
  initiallyFinished: boolean;
  nextStreak: number;
};

export function TodayWorkout({ date, timezone, title, initial, initiallyFinished, nextStreak }: Props) {
  const [rows, setRows] = useState(initial);
  const [finished, setFinished] = useState(initiallyFinished);

  // Next keeps recently visited pages alive, so coming back to Home reuses this
  // component with fresh server data in `initial` (e.g. an exercise just added
  // on the Routine page). Take the new list — which exercises, their order,
  // names, last/best weights — but keep what the user has typed or ticked here.
  // Rows typed in or ticked on this screen keep their local values; every
  // other row takes the server's.
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const [prevInitial, setPrevInitial] = useState(initial);
  if (initial !== prevInitial) {
    setPrevInitial(initial);
    setRows((current) => {
      const local = new Map(current.map((r) => [r.id, r]));
      return initial.map((fresh) => {
        const mine = local.get(fresh.id);
        return mine && touched.has(fresh.id) ? { ...fresh, weight: mine.weight, done: mine.done, isNewPr: mine.isNewPr } : fresh;
      });
    });
    if (initiallyFinished) setFinished(true);
  }
  const [finishing, setFinishing] = useState(false);
  const { toast, show, dismiss } = useToast();
  const router = useRouter();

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

  const doneCount = rows.filter((r) => r.done).length;
  const nextId = rows.find((r) => !r.done)?.id;

  const update = (id: string, patch: Partial<TodayExercise>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    setTouched((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
  };

  const draft = useKeyedDebounce((exerciseId: string, weightKg: number) => {
    void saveWeightDraft({ date, exerciseId, weightKg }).then((res) => {
      if (!res.ok) show({ title: "Not saved", text: res.error, tone: "error" });
    });
  }, 700);

  function changeWeight(row: TodayExercise, value: string) {
    const n = parseWeight(value);
    update(row.id, {
      weight: value,
      isNewPr: row.done && validWeight(n) && row.bestKg !== null && n > row.bestKg,
    });
    if (validWeight(n)) draft.schedule(row.id, n);
  }

  function step(row: TodayExercise, delta: number) {
    const current = parseWeight(row.weight);
    const base = validWeight(current) ? current : 0;
    changeWeight(row, formatKg(Math.max(0, base + delta)));
  }

  async function toggle(row: TodayExercise) {
    if (todayIn(timezone) !== date) {
      show({ title: "It's a new day", text: "Loading today's workout…" });
      router.refresh();
      return;
    }
    const parsed = parseWeight(row.weight);
    const weightKg = parsed === null ? 0 : parsed;
    if (!validWeight(weightKg)) {
      show({ title: "Check the weight", text: "Enter a number between 0 and 1000 kg", tone: "error" });
      return;
    }
    const done = !row.done;
    const isNewPr = done && row.bestKg !== null && weightKg > row.bestKg;
    draft.cancel(row.id);
    update(row.id, { done, isNewPr, weight: parsed === null ? "0" : row.weight });
    if (isNewPr) show({ title: "New personal best", text: `${row.name} · ${formatKg(weightKg)} kg` });

    const res = await saveExerciseLog({ date, exerciseId: row.id, weightKg, done });
    if (!res.ok) {
      update(row.id, { done: row.done, isNewPr: row.isNewPr });
      show({ title: "Not saved", text: res.error, tone: "error" });
    }
  }

  async function finish() {
    setFinishing(true);
    const res = await finishWorkout({ date, title });
    setFinishing(false);
    if (res.ok) {
      setFinished(true);
      show({ title: "Workout saved", text: `Streak: ${nextStreak} ${nextStreak === 1 ? "day" : "days"}` });
    } else {
      show({ title: "Not saved", text: res.error, tone: "error" });
    }
  }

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
        <div
          className="h-full bg-accent shadow-[0_0_12px_var(--color-accent)] transition-[width] duration-500 ease-out-expo"
          style={{ width: `${pct}%` }}
        />
      </div>

      <ul className="mt-5 border-t border-line">
        {rows.map((row) => (
          <li
            key={row.id}
            className={cn(
              "grid grid-cols-[44px_minmax(0,1fr)] items-center gap-x-3.5 gap-y-2.5 border-b border-line py-3 sm:grid-cols-[44px_minmax(0,1fr)_auto]",
              row.id === nextId && "bg-linear-to-r from-accent/8 to-transparent to-70%",
            )}
          >
            <button
              type="button"
              onClick={() => void toggle(row)}
              aria-pressed={row.done}
              aria-label={`${row.done ? "Mark not done" : "Mark done"}: ${row.name}`}
              className={cn(
                "grid size-11 place-items-center rounded-full border-[1.5px] transition-all duration-200 active:scale-95",
                row.done
                  ? "border-accent bg-accent text-on-accent"
                  : "border-line-strong text-transparent hover:border-accent hover:text-accent/55",
              )}
            >
              <CheckIcon size={20} />
            </button>

            <div className="min-w-0">
              <div
                className={cn(
                  "flex flex-wrap items-center gap-2 text-base font-semibold",
                  row.done && "text-muted line-through decoration-muted/50",
                )}
              >
                {row.name}
                {row.isNewPr && <Chip tone="accent">New PR</Chip>}
              </div>
              <p className="mt-0.5 text-[13px] text-muted">
                {row.target}
                {row.lastKg !== null && <> · Last {formatKg(row.lastKg)} kg</>}
                {row.bestKg !== null && <> · Best {formatKg(row.bestKg)} kg</>}
              </p>
            </div>

            <div
              className={cn(
                "col-start-2 flex h-12 w-fit items-center rounded-[3px] border border-line-strong bg-bg/60 transition-[border-color,opacity] focus-within:border-accent sm:col-start-3",
                row.done && "opacity-60",
              )}
            >
              <button
                type="button"
                onClick={() => step(row, -STEP_KG)}
                aria-label={`Decrease ${row.name} weight by ${STEP_KG} kg`}
                className="grid h-full w-11 place-items-center text-muted hover:text-accent"
              >
                <MinusIcon size={16} />
              </button>
              <input
                type="text"
                inputMode="decimal"
                enterKeyHint="done"
                autoComplete="off"
                value={row.weight}
                placeholder="0"
                onChange={(e) => changeWeight(row, e.target.value)}
                onFocus={(e) => e.target.select()}
                aria-label={`${row.name} weight in kilograms`}
                className="h-full w-16 bg-transparent text-right font-display text-xl tabular-nums [font-variation-settings:'wdth'_110] focus:outline-none"
              />
              <span className="pr-0.5 pl-1.5 font-mono text-xs text-muted">kg</span>
              <button
                type="button"
                onClick={() => step(row, STEP_KG)}
                aria-label={`Increase ${row.name} weight by ${STEP_KG} kg`}
                className="grid h-full w-11 place-items-center text-muted hover:text-accent"
              >
                <PlusIcon size={16} />
              </button>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[13px] text-muted">Tap the circle when you finish an exercise. Weights save automatically.</p>
        <Button onClick={() => void finish()} disabled={finished || finishing || doneCount === 0} className="w-full sm:w-auto">
          {finished ? "Workout saved ✓" : finishing ? "Saving…" : "Finish workout"}
        </Button>
      </div>

      <Toast toast={toast} onDismiss={dismiss} />
    </>
  );
}
