"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { addDays, formatLong } from "@/lib/dates";
import { buzz } from "@/lib/haptics";
import { Field, FormMessage, Input } from "@/components/ui/field";
import { dispatch } from "@/features/local/store";
import type { FormState } from "@/lib/action-state";
import { isValidDate } from "@/lib/dates";
import { EDIT_WEIGHT_EVENT, type EditWeightDetail } from "./entry-list";

/** Same rules as the server (schemas/body-weight), checked here so it works offline. */
function check(weightText: string, date: string, today: string): { ok: true; weightKg: number } | { ok: false; state: FormState } {
  const t = weightText.trim().replace(",", ".");
  const weightKg = Number(t);
  if (t === "" || !Number.isFinite(weightKg)) return { ok: false, state: { ok: false, fieldErrors: { weightKg: ["Enter your weight in kg"] } } };
  if (weightKg < 20) return { ok: false, state: { ok: false, fieldErrors: { weightKg: ["Weight must be at least 20 kg"] } } };
  if (weightKg > 400) return { ok: false, state: { ok: false, fieldErrors: { weightKg: ["Weight must be under 400 kg"] } } };
  if (!isValidDate(date)) return { ok: false, state: { ok: false, fieldErrors: { date: ["Pick a valid date"] } } };
  if (date > today) return { ok: false, state: { ok: false, fieldErrors: { date: ["That date is in the future."] } } };
  return { ok: true, weightKg };
}

type Props = {
  today: string;
  /** Pre-fills the input so logging is usually one tap. */
  latestKg: number | null;
  /** Compact = weight only, logged for today (dashboard). */
  compact?: boolean;
  /** Today already has an entry: the button changes it rather than reading as if nothing's logged. */
  loggedToday?: boolean;
};

export function BodyWeightForm({ today, latestKg, compact = false, loggedToday = false }: Props) {
  const [state, setState] = useState<FormState>({ ok: true });
  const errors = state.fieldErrors ?? {};
  const weightError = errors.weightKg?.[0] ?? errors.date?.[0];
  // Controlled, because React resets uncontrolled fields after every form
  // action — even a failed one — which would silently switch the date back
  // to today and overwrite today's entry on the next save.
  const [weight, setWeight] = useState(latestKg === null ? "" : String(latestKg));
  const [date, setDate] = useState(today);
  // Another day than today/yesterday: the calendar field appears.
  const [otherDay, setOtherDay] = useState(false);

  /** Saved on the phone at once (shows everywhere), sent when there's signal. */
  function submit(e: FormEvent) {
    e.preventDefault();
    const on = compact ? today : date;
    const result = check(weight, on, today);
    if (!result.ok) return setState(result.state);
    dispatch({ t: "bodyWeight", date: on, weightKg: result.weightKg });
    setState({ ok: true, message: "Saved" });
    buzz();
  }

  // A history entry was tapped: load it here to change it.
  useEffect(() => {
    if (compact) return;
    const onEdit = (e: Event) => {
      const { date: d, weightKg } = (e as CustomEvent<EditWeightDetail>).detail;
      setDate(d);
      setOtherDay(d !== today && d !== addDays(today, -1));
      setWeight(String(weightKg));
      const input = document.getElementById("bw-weight") as HTMLInputElement | null;
      input?.scrollIntoView({ block: "center", behavior: "smooth" });
      input?.focus({ preventScroll: true });
    };
    window.addEventListener(EDIT_WEIGHT_EVENT, onEdit);
    return () => window.removeEventListener(EDIT_WEIGHT_EVENT, onEdit);
  }, [compact, today]);

  if (compact) {
    return (
      <form onSubmit={submit} noValidate className="flex flex-col gap-2">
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
          <Button type="submit" variant={loggedToday ? "ghost" : "accent"} className="shrink-0">
            {loggedToday ? "Update today" : "Log today"}
          </Button>
        </div>
        {weightError ? <p className="text-[13px] text-danger">{weightError}</p> : <FormMessage ok={state.ok} message={state.message} />}
      </form>
    );
  }

  const quick = [
    { label: "Today", value: today },
    { label: "Yesterday", value: addDays(today, -1) },
  ];
  const chip = (on: boolean) =>
    cn(
      "h-11 rounded-[2px] border px-3.5 text-[13px] transition-[color,background-color,transform] duration-150 active:scale-95",
      on ? "border-accent bg-accent text-on-accent" : "border-line-strong text-muted hover:text-text",
    );

  // Weight, then the day (in words, not a locale-dependent 09/12 that reads as 12 Sep), then one full-width Save.
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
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
      <fieldset className="flex flex-col gap-2">
        <legend className="label mb-2">Day</legend>
        <div className="flex flex-wrap gap-2">
          {quick.map((d) => (
            <button
              key={d.label}
              type="button"
              onClick={() => {
                setDate(d.value);
                setOtherDay(false);
              }}
              aria-pressed={!otherDay && date === d.value}
              className={chip(!otherDay && date === d.value)}
            >
              {d.label}
            </button>
          ))}
          <button type="button" onClick={() => setOtherDay(true)} aria-pressed={otherDay} className={chip(otherDay)}>
            Other day
          </button>
        </div>
        {otherDay && (
          <>
            <label htmlFor="bw-date" className="sr-only">
              Date
            </label>
            <Input
              id="bw-date"
              name="date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              max={today}
              aria-invalid={Boolean(errors.date)}
            />
          </>
        )}
        <p className="text-[13px] text-muted" aria-live="polite">
          {isValidDate(date) ? formatLong(date) : "Pick a date"}
        </p>
        {errors.date?.[0] && <p className="text-[13px] text-danger">{errors.date[0]}</p>}
      </fieldset>
      <Button type="submit" className="w-full sm:w-auto sm:self-start">
        Save
      </Button>
      <FormMessage ok={state.ok} message={state.fieldErrors ? undefined : state.message} />
    </form>
  );
}
