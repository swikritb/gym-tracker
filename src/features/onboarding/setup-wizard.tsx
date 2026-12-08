"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { CheckIcon, PlusIcon, XIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { cn } from "@/components/ui/cn";
import { FormMessage, inputClass } from "@/components/ui/field";
import { WEEKDAY_LONG, WEEKDAY_SHORT } from "@/lib/dates";
import { normalizeExerciseName, sameExerciseName } from "@/lib/exercise-name";
import { formatTarget } from "@/lib/format";
import { buildPlan, CATALOG, PLANS, type PlanId, type StarterDay, type StarterExercise } from "@/lib/starter-plans";
import type { Weekday } from "@/types/domain";
import { createStarterRoutine } from "./actions";

const ALL_DAYS: Weekday[] = [0, 1, 2, 3, 4, 5, 6];
const PICK_LIST = Object.values(CATALOG);
const MAX_PER_DAY = 30;

export function SetupWizard({ firstName }: { firstName: string | null }) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [days, setDays] = useState<Weekday[]>([0, 2, 4]);
  const [plan, setPlan] = useState<PlanId | null>(null);
  // "I'll pick myself": exercises chosen per weekday.
  const [custom, setCustom] = useState<Partial<Record<Weekday, StarterExercise[]>>>({});
  const [activeDay, setActiveDay] = useState<Weekday>(0);
  const [saving, startSaving] = useTransition();
  const [error, setError] = useState<string>();

  const sortedDays = [...days].sort((a, b) => a - b);
  const week: StarterDay[] =
    plan === null ? [] : plan === "custom" ? sortedDays.map((d) => ({ weekday: d, title: null, exercises: custom[d] ?? [] })) : buildPlan(plan, sortedDays);
  const customReady = plan !== "custom" || sortedDays.every((d) => (custom[d]?.length ?? 0) > 0);

  const toggleDay = (d: Weekday) => setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));

  function choosePlan(id: PlanId) {
    setPlan(id);
    if (id === "custom") setActiveDay(sortedDays[0]!);
  }

  // Blocks a second tap before the first one's "Setting up…" state shows.
  const submitting = useRef(false);
  function create() {
    if (submitting.current) return;
    submitting.current = true;
    setError(undefined);
    startSaving(async () => {
      const res = await createStarterRoutine(week);
      if (res.ok) {
        router.replace("/");
        return; // stay locked while leaving the page
      }
      submitting.current = false;
      setError(res.error);
    });
  }

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="label">Step {step} of 3</p>
          <h1 className="mt-2 font-display text-[34px] leading-none sm:text-4xl">
            {step === 1
              ? firstName
                ? `Hi ${firstName}. Which days do you train?`
                : "Which days do you train?"
              : step === 2
                ? "Pick a starting plan"
                : "Your week"}
          </h1>
        </div>
        <Link href="/routine" className="shrink-0 pt-1 text-[13px] text-muted underline-offset-4 hover:text-accent hover:underline">
          Skip
        </Link>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-text/9" aria-hidden="true">
        <div className="h-full bg-accent transition-[width] duration-300" style={{ width: `${(step / 3) * 100}%` }} />
      </div>

      {step === 1 && (
        <Card>
          <div role="group" aria-label="Training days" className="grid grid-cols-7 gap-1.5">
            {ALL_DAYS.map((d) => {
              const on = days.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  aria-label={WEEKDAY_LONG[d]}
                  onClick={() => toggleDay(d)}
                  className={cn(
                    "flex min-h-16 flex-col items-center justify-center gap-1 rounded-[3px] border transition-colors",
                    on ? "border-accent bg-accent/12 text-accent" : "hatch-soft border-line text-muted hover:border-line-strong",
                  )}
                >
                  <span className="label text-inherit!">{WEEKDAY_SHORT[d]}</span>
                  <span className="text-[11px]">{on ? "Train" : "Rest"}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-4 text-sm text-muted">
            {days.length === 0 ? "Pick at least one day." : `${days.length} ${days.length === 1 ? "day" : "days"} a week. Rest days never break your streak.`}
          </p>
        </Card>
      )}

      {step === 2 && (
        <>
          <div role="group" aria-label="Starting plan" className="flex flex-col gap-2">
            {PLANS.map((p) => {
              const selected = plan === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => choosePlan(p.id)}
                  className={cn(
                    "flex items-start gap-3 rounded-[4px] border p-4 text-left transition-colors",
                    selected ? "border-accent bg-accent/8" : "border-line bg-surface-solid/50 hover:border-line-strong",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border",
                      selected ? "border-accent bg-accent text-on-accent" : "border-line-strong",
                    )}
                  >
                    {selected && <CheckIcon size={13} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 font-semibold">
                      {p.name}
                      {p.bestFor(days.length) && <Chip tone="accent">Good for {days.length} days</Chip>}
                    </span>
                    <span className="mt-0.5 block text-[13px] text-muted">{p.blurb}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {plan === "custom" && <CustomPicker days={sortedDays} active={activeDay} onActive={setActiveDay} picks={custom} onPicks={setCustom} />}
        </>
      )}

      {step === 3 && (
        <Card>
          <ol className="flex flex-col divide-y divide-line">
            {week.map((d) => (
              <li key={d.weekday} className="py-3 first:pt-0 last:pb-0">
                <p className="flex items-baseline gap-2">
                  <span className="label w-10 shrink-0">{WEEKDAY_SHORT[d.weekday]}</span>
                  <span className="font-semibold">{d.title ?? `${d.exercises.length} ${d.exercises.length === 1 ? "exercise" : "exercises"}`}</span>
                </p>
                <p className="mt-1 ml-12 text-[13px] text-muted">{d.exercises.map((e) => e.name).join(" · ")}</p>
              </li>
            ))}
          </ol>
          <p className="mt-4 border-t border-line pt-4 text-[13px] text-muted">
            {ALL_DAYS.filter((d) => !days.includes(d))
              .map((d) => WEEKDAY_SHORT[d])
              .join(", ") || "No"}{" "}
            rest days. You can change anything later on the Routine page.
          </p>
          {error && (
            <div className="mt-3">
              <FormMessage ok={false} message={error} />
            </div>
          )}
        </Card>
      )}

      <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+76px)] z-10 flex gap-2 md:bottom-4">
        {step > 1 && (
          <Button variant="ghost" onClick={() => setStep((s) => (s === 3 ? 2 : 1))} disabled={saving} className="bg-bg">
            Back
          </Button>
        )}
        {step === 1 && (
          <Button onClick={() => setStep(2)} disabled={days.length === 0} className="flex-1">
            Next
          </Button>
        )}
        {step === 2 && (
          <Button onClick={() => setStep(3)} disabled={plan === null || !customReady} className="flex-1">
            {plan === "custom" && !customReady ? "Add exercises to every day" : "Next"}
          </Button>
        )}
        {step === 3 && (
          <Button onClick={create} disabled={saving} className="flex-1">
            {saving ? "Setting up…" : "Create my week"}
          </Button>
        )}
      </div>
    </div>
  );
}

function CustomPicker({
  days,
  active,
  onActive,
  picks,
  onPicks,
}: {
  days: Weekday[];
  active: Weekday;
  onActive: (d: Weekday) => void;
  picks: Partial<Record<Weekday, StarterExercise[]>>;
  onPicks: (fn: (prev: Partial<Record<Weekday, StarterExercise[]>>) => Partial<Record<Weekday, StarterExercise[]>>) => void;
}) {
  const [own, setOwn] = useState("");
  const day = days.includes(active) ? active : days[0]!;
  const chosen = picks[day] ?? [];
  const has = (name: string) => chosen.some((e) => sameExerciseName(e.name, name));
  const full = chosen.length >= MAX_PER_DAY;

  const toggle = (e: StarterExercise) =>
    onPicks((prev) => {
      const list = prev[day] ?? [];
      const removing = list.some((x) => sameExerciseName(x.name, e.name));
      if (!removing && list.length >= MAX_PER_DAY) return prev;
      return { ...prev, [day]: list.some((x) => sameExerciseName(x.name, e.name)) ? list.filter((x) => !sameExerciseName(x.name, e.name)) : [...list, e] };
    });

  function addOwn() {
    const name = own.trim().replace(/\s+/g, " ");
    if (!name || normalizeExerciseName(name).length > 80) return;
    if (!has(name)) toggle(PICK_LIST.find((e) => sameExerciseName(e.name, name)) ?? { name, targetSets: 3, repMin: 8, repMax: 12 });
    setOwn("");
  }

  // Exercises typed in by the user (not in the common list) for this day.
  const extras = chosen.filter((e) => !PICK_LIST.some((c) => sameExerciseName(c.name, e.name)));

  return (
    <Card>
      <div role="group" aria-label="Training day" className="mb-4 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
        {days.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={d === day}
            onClick={() => onActive(d)}
            className={cn(
              "flex h-10 shrink-0 items-center gap-1.5 rounded-[2px] border px-3 text-[13px]",
              d === day ? "border-accent bg-accent text-on-accent" : "border-line-strong text-muted",
            )}
          >
            {WEEKDAY_SHORT[d]}
            <span className="tabular-nums opacity-80">{picks[d]?.length ?? 0}</span>
          </button>
        ))}
      </div>
      <p className="label mb-2">Tap to add to {WEEKDAY_LONG[day]}</p>
      <div className="flex flex-wrap gap-1.5">
        {[...PICK_LIST, ...extras].map((e) => {
          const on = has(e.name);
          return (
            <button
              key={e.name}
              type="button"
              aria-pressed={on}
              disabled={!on && full}
              onClick={() => toggle(e)}
              title={formatTarget(e.targetSets, e.repMin, e.repMax)}
              className={cn(
                "flex h-10 items-center gap-1.5 rounded-[2px] border px-3 text-[13px] transition-colors",
                on ? "border-accent bg-accent/12 text-accent" : "border-line-strong text-muted hover:text-text disabled:opacity-40 disabled:hover:text-muted",
              )}
            >
              {on ? <CheckIcon size={13} /> : <PlusIcon size={13} />}
              {e.name}
              {on && extras.includes(e) && <XIcon size={12} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          addOwn();
        }}
      >
        <input
          value={own}
          onChange={(e) => setOwn(e.target.value)}
          maxLength={80}
          placeholder="Add your own exercise"
          aria-label="Add your own exercise"
          className={inputClass}
        />
        <Button type="submit" variant="ghost" disabled={!own.trim() || full} className="shrink-0">
          Add
        </Button>
      </form>
      <p className="mt-3 text-[12px] text-muted">
        {full ? `That's the limit of ${MAX_PER_DAY} exercises for one day.` : "New exercises start at 3 × 8–12. Change targets any time in Routine."}
      </p>
    </Card>
  );
}
