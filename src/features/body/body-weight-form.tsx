"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input } from "@/components/ui/field";
import { initialFormState } from "@/lib/action-state";
import { logBodyWeight } from "./actions";

type Props = {
  today: string;
  /** Pre-fills the input so logging is usually one tap. */
  latestKg: number | null;
  /** Compact = weight only, logged for today (dashboard). */
  compact?: boolean;
};

export function BodyWeightForm({ today, latestKg, compact = false }: Props) {
  const [state, action, pending] = useActionState(logBodyWeight, initialFormState);
  const errors = state.fieldErrors ?? {};
  const weightError = errors.weightKg?.[0] ?? errors.date?.[0];

  if (compact) {
    return (
      <form action={action} className="flex flex-col gap-2">
        <input type="hidden" name="date" value={today} />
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
              defaultValue={latestKg ?? ""}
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
        {weightError ? (
          <p className="text-[13px] text-danger">{weightError}</p>
        ) : (
          <FormMessage ok={state.ok} message={state.message} />
        )}
      </form>
    );
  }

  return (
    <form action={action} className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <Field label="Weight (kg)" htmlFor="bw-weight" error={errors.weightKg}>
        <Input
          id="bw-weight"
          name="weightKg"
          inputMode="decimal"
          autoComplete="off"
          defaultValue={latestKg ?? ""}
          placeholder="e.g. 78.4"
          aria-invalid={Boolean(errors.weightKg)}
          className="tabular-nums"
        />
      </Field>
      <Field label="Date" htmlFor="bw-date" error={errors.date}>
        <Input id="bw-date" name="date" type="date" defaultValue={today} max={today} aria-invalid={Boolean(errors.date)} />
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
