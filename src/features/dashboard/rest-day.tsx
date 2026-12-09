"use client";

import { useState } from "react";
import { ChevronRightIcon, ShieldIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { TodayWorkout } from "@/features/workout/today-workout";
import type { Weekday } from "@/types/domain";
import type { DashboardData } from "./data";

type Props = {
  userId: string;
  date: string;
  timezone: string;
  options: DashboardData["restOptions"];
  initialPick: Weekday | null;
  finished: boolean;
  nextStreak: number;
  next: DashboardData["nextWorkout"];
};

/** Rest day, with the option to do one of the week's workouts today anyway. */
export function RestDay({ userId, date, timezone, options, initialPick, finished, nextStreak, next }: Props) {
  const [pick, setPick] = useState<Weekday | null>(initialPick);
  const [choosing, setChoosing] = useState(false);
  const chosen = options.find((o) => o.weekday === pick);

  if (chosen) {
    return (
      <>
        <TodayWorkout
          key={`${date}-${chosen.weekday}`}
          userId={userId}
          date={date}
          timezone={timezone}
          title={chosen.title}
          initial={chosen.exercises}
          initiallyFinished={finished}
          nextStreak={nextStreak}
        />
        <button
          type="button"
          onClick={() => setPick(null)}
          className="mt-4 min-h-11 text-[13px] text-muted underline-offset-4 hover:text-accent hover:underline"
        >
          Pick a different workout
        </button>
      </>
    );
  }

  return (
    <div className="flex flex-col gap-4 py-2">
      <div className="flex items-center gap-3">
        <span className="grid size-12 place-items-center rounded-[3px] border border-accent/55 text-accent">
          <ShieldIcon size={24} />
        </span>
        <div>
          <h2 id="today-h" className="text-xl font-semibold">
            Recovery day
          </h2>
          <p className="text-sm text-muted">Your streak is protected today.</p>
        </div>
      </div>
      {next && (
        <p className="border-t border-line pt-4 text-sm text-muted">
          Next up:{" "}
          <span className="font-semibold text-text">
            {next.short} · {next.label}
          </span>{" "}
          — {next.count} {next.count === 1 ? "exercise" : "exercises"}
        </p>
      )}
      {options.length > 0 &&
        (choosing ? (
          <div className="flex flex-col gap-1.5" role="group" aria-label="Choose a workout for today">
            <p className="label mb-1">Do one of your workouts today</p>
            {options.map((o) => (
              <button
                key={o.weekday}
                type="button"
                onClick={() => setPick(o.weekday)}
                className="flex min-h-12 items-center justify-between gap-3 rounded-[3px] border border-line-strong px-3.5 text-left hover:border-accent"
              >
                <span className="min-w-0">
                  <span className="font-semibold">{o.title}</span>
                  <span className="ml-2 text-[13px] text-muted">
                    {o.short} · {o.exercises.length} {o.exercises.length === 1 ? "exercise" : "exercises"}
                  </span>
                </span>
                <ChevronRightIcon size={18} className="shrink-0 text-muted" />
              </button>
            ))}
          </div>
        ) : (
          <Button variant="ghost" onClick={() => setChoosing(true)} className="self-start">
            Train anyway
          </Button>
        ))}
    </div>
  );
}
