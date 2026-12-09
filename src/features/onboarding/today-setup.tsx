"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { CheckIcon, PlusIcon, XIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { FormMessage, inputClass } from "@/components/ui/field";
import { WEEKDAY_LONG } from "@/lib/dates";
import { COMMON_LIFTS, DEFAULT_TARGET, type StarterExercise } from "@/lib/common-lifts";
import { normalizeExerciseName, sameExerciseName } from "@/lib/exercise-name";
import { formatTarget } from "@/lib/format";
import { callAction, OFFLINE_MESSAGE } from "@/lib/network";
import type { Weekday } from "@/types/domain";
import { refresh } from "@/features/local/store";
import { createTodayRoutine } from "./actions";

const MAX_EXERCISES = 30;

/** First login: pick what you're training today, then go straight to logging it. */
export function TodaySetup({ firstName, weekday }: { firstName: string | null; weekday: Weekday }) {
  const router = useRouter();
  const [chosen, setChosen] = useState<StarterExercise[]>([]);
  const [own, setOwn] = useState("");
  const [saving, startSaving] = useTransition();
  const [error, setError] = useState<string>();

  const has = (name: string) => chosen.some((e) => sameExerciseName(e.name, name));
  const full = chosen.length >= MAX_EXERCISES;
  // Exercises typed in by the user (not in the common list).
  const extras = chosen.filter((e) => !COMMON_LIFTS.some((c) => sameExerciseName(c.name, e.name)));

  const toggle = (e: StarterExercise) =>
    setChosen((list) =>
      list.some((x) => sameExerciseName(x.name, e.name))
        ? list.filter((x) => !sameExerciseName(x.name, e.name))
        : list.length >= MAX_EXERCISES
          ? list
          : [...list, e],
    );

  function addOwn() {
    const name = own.trim().replace(/\s+/g, " ");
    if (!name || normalizeExerciseName(name).length > 80) return;
    if (!has(name)) toggle(COMMON_LIFTS.find((e) => sameExerciseName(e.name, name)) ?? { name, ...DEFAULT_TARGET });
    setOwn("");
  }

  // Blocks a second tap before the "Saving…" state shows.
  const submitting = useRef(false);
  function start() {
    if (submitting.current || chosen.length === 0) return;
    submitting.current = true;
    setError(undefined);
    startSaving(async () => {
      const res = await callAction(() => createTodayRoutine({ exercises: chosen }), { ok: false, error: OFFLINE_MESSAGE } as const);
      if (res.ok) {
        await refresh(true); // Home shows the new routine straight away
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
          <p className="label">{firstName ? `Welcome, ${firstName}` : "Welcome"}</p>
          <h1 className="mt-2 font-display text-[34px] leading-none sm:text-4xl">What are you training today?</h1>
          <p className="mt-2 text-sm text-muted">
            Pick your exercises. They’ll be saved as your {WEEKDAY_LONG[weekday]} workout — set up other days any time in Routine.
          </p>
        </div>
        <Link
          href="/routine"
          className="-my-2.5 inline-flex min-h-11 items-center shrink-0 text-[13px] text-muted underline-offset-4 hover:text-accent hover:underline"
        >
          Skip
        </Link>
      </div>

      <Card>
        <div className="flex flex-wrap gap-1.5">
          {[...COMMON_LIFTS, ...extras].map((e) => {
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
                  "flex h-10 max-w-full items-center gap-1.5 rounded-[2px] border px-3 text-[13px] transition-colors",
                  on ? "border-accent bg-accent/12 text-accent" : "border-line-strong text-muted hover:text-text disabled:opacity-40 disabled:hover:text-muted",
                )}
              >
                {on ? <CheckIcon size={13} /> : <PlusIcon size={13} />}
                <span className="max-w-56 truncate">{e.name}</span>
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
            autoCapitalize="words"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            aria-label="Add your own exercise"
            className={inputClass}
          />
          <Button type="submit" variant="ghost" disabled={!own.trim() || full} className="shrink-0">
            Add
          </Button>
        </form>
        <p className="mt-3 text-[12px] text-muted">
          {full ? `That's the limit of ${MAX_EXERCISES} exercises.` : "New exercises start at 3 × 8–12. Change targets any time in Routine."}
        </p>
      </Card>

      <FormMessage ok={false} message={error} />

      <Button onClick={start} disabled={saving || chosen.length === 0}>
        {saving
          ? "Saving…"
          : chosen.length === 0
            ? "Pick at least one exercise"
            : `Start today’s workout · ${chosen.length} ${chosen.length === 1 ? "exercise" : "exercises"}`}
      </Button>
    </div>
  );
}
