"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/icons";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Card } from "@/components/ui/card";
import { pastDay } from "@/features/local/derive";
import { LocalGate, useToday } from "@/features/local/local-gate";
import type { Replica } from "@/features/local/types";
import { TodayWorkout } from "@/features/workout/today-workout";
import { addDays, formatShort, isValidDate, WEEKDAY_LONG, WEEKDAY_SHORT, weekdayOf } from "@/lib/dates";
import type { Weekday } from "@/types/domain";

/**
 * Edit what was logged on a past day (/day?date=YYYY-MM-DD[&from=weekday]):
 * sets, weights, reps and ticks. From the phone's copy of the data, so any
 * day opens offline. The date is in the query, so one cached page serves them all.
 */
export function DayView() {
  const fallback = <PageSkeleton label="Loading day" />;
  return (
    <Suspense fallback={fallback}>
      <LocalGate fallback={fallback}>{(r) => <Day replica={r} />}</LocalGate>
    </Suspense>
  );
}

function Day({ replica }: { replica: Replica }) {
  const params = useSearchParams();
  const router = useRouter();
  const date = params.get("date") ?? "";
  const from = params.get("from");
  const today = useToday(replica.profile.timezone);
  const valid = isValidDate(date);
  // Today is edited on Home; the future can't be logged.
  const isPast = valid && date < today;
  useEffect(() => {
    if (valid && !isPast) router.replace("/");
  }, [valid, isPast, router]);
  const fromWeekday = from !== null && /^[0-6]$/.test(from) ? (Number(from) as Weekday) : undefined;
  const data = useMemo(() => (isPast ? pastDay(replica, date, fromWeekday) : null), [replica, date, fromWeekday, isPast]);

  if (!valid) {
    return (
      <Card className="max-w-xl">
        <p className="font-semibold">That day doesn’t exist</p>
        <Link href="/" className="mt-3 inline-flex min-h-11 items-center text-sm text-accent underline-offset-4 hover:underline">
          Back to today
        </Link>
      </Card>
    );
  }
  if (!data) return <PageSkeleton label="Loading day" />;
  const next = addDays(date, 1);
  const nextHref = next === today ? "/" : `/day?date=${next}`;

  return (
    <>
      <header className="mb-4 flex animate-rise items-end justify-between gap-4 md:mb-8">
        <div className="min-w-0">
          <p className="label mb-2 md:mb-3">{date === addDays(today, -1) ? "Yesterday" : "Past day"}</p>
          <h1 className="font-display text-[clamp(30px,8vw,52px)]">
            {WEEKDAY_SHORT[weekdayOf(date)]} {formatShort(date)}
          </h1>
        </div>
        <nav aria-label="Other days" className="flex shrink-0 gap-2">
          <Link
            href={`/day?date=${addDays(date, -1)}`}
            aria-label="Previous day"
            className="grid size-11 place-items-center rounded-[3px] border border-line-strong transition-transform hover:border-accent active:scale-90"
          >
            <ChevronLeftIcon size={18} />
          </Link>
          <Link
            href={nextHref}
            aria-label={next === today ? "Today" : "Next day"}
            className="grid size-11 place-items-center rounded-[3px] border border-line-strong transition-transform hover:border-accent active:scale-90"
          >
            <ChevronRightIcon size={18} />
          </Link>
        </nav>
      </header>

      <Card aria-labelledby="today-h" className="animate-rise">
        {data.exercises.length > 0 ? (
          <TodayWorkout
            key={`${date}:${fromWeekday ?? ""}`}
            past
            date={date}
            timezone={replica.profile.timezone}
            title={data.title}
            initial={data.exercises}
            initiallyFinished={data.finished}
            nextStreak={0}
          />
        ) : (
          <div className="flex flex-col gap-4 py-2">
            <div>
              <h2 id="today-h" className="text-lg font-semibold">
                Nothing logged
              </h2>
              <p className="mt-1 text-sm text-muted">
                Nothing was logged on {WEEKDAY_LONG[weekdayOf(date)]}.
                {data.trainingDays.length > 0 ? " Trained? Pick the workout you did:" : " Add exercises in Routine to log a workout."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {data.trainingDays.map((d) => (
                <Link
                  key={d.weekday}
                  href={`/day?date=${date}&from=${d.weekday}`}
                  className="flex min-h-12 items-center gap-2 rounded-[3px] border border-line-strong px-3.5 transition-[border-color,transform] hover:border-accent active:scale-[0.97]"
                >
                  <span className="font-semibold">{d.title}</span>
                  <span className="text-[13px] text-muted">
                    {d.short} · {d.count} {d.count === 1 ? "exercise" : "exercises"}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </Card>
    </>
  );
}
