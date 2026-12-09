"use client";

import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { addDays } from "@/lib/dates";
import { buzz } from "@/lib/haptics";
import { Field, FormMessage, Input } from "@/components/ui/field";
import { initialFormState } from "@/lib/action-state";
import { guardForm } from "@/lib/network";
import { logBodyWeight } from "./actions";
import { EDIT_WEIGHT_EVENT, type EditWeightDetail } from "./entry-list";

// A lost connection shows a message instead of the error page.
const guardedLogBodyWeight = guardForm(logBodyWeight);

type Props = {
  today: string;
  /** Pre-fills the input so logging is usually one tap. */
  latestKg: number | null;
  /** Compact = weight only, logged for the server's "today" (dashboard). */
  compact?: boolean;
};

export function BodyWeightForm({ today, latestKg, compact = false }: Props) {
  const [state, action, pending] = useActionState(guardedLogBodyWeight, initialFormState);
  const errors = state.fieldErrors ?? {};
  const weightError = errors.weightKg?.[0] ?? errors.date?.[0];
  // Controlled, because React resets uncontrolled fields after every form
  // action — even a failed one — which would silently switch the date back
  // to today and overwrite today's entry on the next save.
  const [weight, setWeight] = useState(latestKg === null ? "" : String(latestKg));
  const [date, setDate] = useState(today);

  useEffect(() => {
    if (state.ok && state.message) buzz();
  }, [state]);

  // A history entry was tapped: load it here to change it.
  useEffect(() => {
    if (compact) return;
    const onEdit = (e: Event) => {
      const { date: d, weightKg } = (e as CustomEvent<EditWeightDetail>).detail;
      setDate(d);
      setWeight(String(weightKg));
      const input = document.getElementById("bw-weight") as HTMLInputElement | null;
      input?.scrollIntoView({ block: "center", behavior: "smooth" });
      input?.focus({ preventScroll: true });
    };
    window.addEventListener(EDIT_WEIGHT_EVENT, onEdit);
    return () => window.removeEventListener(EDIT_WEIGHT_EVENT, onEdit);
  }, [compact]);

  if (compact) {
    return (
      <form action={action} className="flex flex-col gap-2">
        <div className="flex gap-2">
          <label htmlFor="bw-quick" className="sr-only">
            Today’s body weight in kg
          </label>
          <div className="relative flex-1">
            <Input
              id="bw-quick"
              name="weightKg"
              inputMode="decimal"
              autoComplete="off"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder="e.g. 78.4"
              aria-invalid={Boolean(weightError)}
              className="pr-10 tabular-nums"
            />
            <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-muted">kg</span>
          </div>
          <Button type="submit" disabled={pending} className="shrink-0">
            {pending ? "…" : "Log today"}
          </Button>
        </div>
        {weightError ? <p className="text-[13px] text-danger">{weightError}</p> : <FormMessage ok={state.ok} message={state.message} />}
      </form>
    );
  }

  return (
    <form action={action} className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-start sm:[&>button]:mt-[22px]">
      <Field label="Weight (kg)" htmlFor="bw-weight" error={errors.weightKg}>
        <Input
          id="bw-weight"
          name="weightKg"
          inputMode="decimal"
          autoComplete="off"
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
          placeholder="e.g. 78.4"
          aria-invalid={Boolean(errors.weightKg)}
          className="tabular-nums"
        />
      </Field>
      <Field label="Date" htmlFor="bw-date" error={errors.date}>
        <Input id="bw-date" name="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} max={today} aria-invalid={Boolean(errors.date)} />
        <div className="flex gap-2" role="group" aria-label="Quick date">
          {[
            { label: "Today", value: today },
            { label: "Yesterday", value: addDays(today, -1) },
          ].map((d) => (
            <button
              key={d.label}
              type="button"
              onClick={() => setDate(d.value)}
              aria-pressed={date === d.value}
              className={cn(
                "h-10 rounded-[2px] border px-3.5 text-[13px] transition-[color,background-color,transform] duration-150 active:scale-95",
                date === d.value ? "border-accent bg-accent text-on-accent" : "border-line-strong text-muted hover:text-text",
              )}
            >
              {d.label}
            </button>
          ))}
        </div>
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </Button>
      <div className="sm:col-span-3">
        <FormMessage ok={state.ok} message={state.fieldErrors ? undefined : state.message} />
      </div>
    </form>
  );
}
