import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeftIcon, ChevronRightIcon, FlameIcon } from "@/components/icons";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { CountUp } from "@/components/ui/count-up";
import { addMonths, dayOfMonth, daysInMonth, formatMonth, isValidMonth, monthOf, todayIn, WEEKDAY_SHORT, weekdayOf } from "@/lib/dates";
import { computeStreak, statusRange, type StreakInput } from "@/lib/streak";
import { STATUS_CELL, StreakLegend } from "@/features/streak/streak-card";
import { getTrainedDates } from "@/services/logs";
import { getProfile } from "@/services/profile";
import { getRoutine, restWeekdays } from "@/services/routine";

export const metadata: Metadata = { title: "Streak" };

export default function StreakPage({ searchParams }: PageProps<"/streak">) {
  return (
    <>
      <PageHeader title="Streak" subtitle="Rest days keep your streak alive. Only a skipped workout day breaks it." />
      <Suspense fallback={<PageSkeleton label="Loading streak" />}>
        <Streak searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Streak({ searchParams }: { searchParams: PageProps<"/streak">["searchParams"] }) {
  const [{ month: param }, profile, routine, trained] = await Promise.all([searchParams, getProfile(), getRoutine(), getTrainedDates()]);
  const today = todayIn(profile.timezone);
  const input: StreakInput = { trainedDates: trained, restWeekdays: restWeekdays(routine), startDate: profile.startDate, today };
  const streak = computeStreak(input);

  const thisMonth = monthOf(today);
  const month = typeof param === "string" && isValidMonth(param) && param <= thisMonth ? param : thisMonth;
  const first = `${month}-01`;
  const days = statusRange(first, `${month}-${String(daysInMonth(month)).padStart(2, "0")}`, input);
  const lead = weekdayOf(first);
  const trainedInMonth = days.filter((d) => d.status === "trained").length;
  const missedInMonth = days.filter((d) => d.status === "missed").length;
  const prev = addMonths(month, -1);
  const next = addMonths(month, 1);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <Card className="lg:col-span-5">
        <p className="label">Current streak</p>
        <div className="mt-3 flex items-end gap-3">
          <span className="font-display text-[96px] leading-[0.82] tracking-[-0.04em] tabular-nums sm:text-[120px]">
            <CountUp value={streak.current} />
          </span>
          <FlameIcon size={44} className="mb-2 text-accent" />
        </div>
        <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-line pt-4">
          <div>
            <dt className="label">Longest</dt>
            <dd className="mt-1 font-display text-2xl tabular-nums">
              {streak.longest} {streak.longest === 1 ? "day" : "days"}
            </dd>
          </div>
          <div>
            <dt className="label">Sessions in streak</dt>
            <dd className="mt-1 font-display text-2xl tabular-nums">{streak.sessions}</dd>
          </div>
        </dl>
        <ul className="mt-6 space-y-2 border-t border-line pt-4 text-sm text-muted">
          <li>
            <span className="text-text">Trained day</span> — adds to your streak.
          </li>
          <li>
            <span className="text-text">Rest day</span> (no exercises planned) — keeps it going.
          </li>
          <li>
            <span className="text-text">Missed workout day</span> — resets it.
          </li>
          <li>
            <span className="text-text">Today</span> — never counts as missed until it’s over.
          </li>
        </ul>
      </Card>

      <Card className="lg:col-span-7" aria-labelledby="cal-h">
        <div className="mb-4 flex items-center justify-between gap-2">
          <Link
            href={`/streak?month=${prev}`}
            scroll={false}
            aria-label="Previous month"
            className="grid size-11 place-items-center rounded-[3px] border border-line-strong hover:border-accent"
          >
            <ChevronLeftIcon size={18} />
          </Link>
          <h2 id="cal-h" className="text-lg font-semibold">
            {formatMonth(month)}
          </h2>
          {month < thisMonth ? (
            <Link
              href={`/streak?month=${next}`}
              scroll={false}
              aria-label="Next month"
              className="grid size-11 place-items-center rounded-[3px] border border-line-strong hover:border-accent"
            >
              <ChevronRightIcon size={18} />
            </Link>
          ) : (
            <span className="size-11" />
          )}
        </div>

        <div className="grid grid-cols-7 gap-1 max-sm:-mx-2 sm:gap-2" role="grid" aria-label={formatMonth(month)}>
          {WEEKDAY_SHORT.map((d) => (
            <div key={d} className="label pb-1 text-center" role="columnheader">
              {d.charAt(0)}
              <span className="sr-only">{d.slice(1)}</span>
            </div>
          ))}
          {Array.from({ length: lead }, (_, i) => (
            <div key={`lead-${i}`} />
          ))}
          {days.map((d) => {
            const cell = cn(
              "flex aspect-square items-start justify-end rounded-[3px] p-1.5 font-mono text-[11px]",
              STATUS_CELL[d.status],
              d.status === "trained" ? "text-on-accent" : "text-muted",
              d.date === today && "ring-1 ring-text ring-offset-2 ring-offset-bg",
            );
            // Past days and today open for editing; the future can't be logged.
            return d.date > today ? (
              <div key={d.date} role="gridcell" aria-label={`${d.date}: ${d.status}`} className={cell}>
                {dayOfMonth(d.date)}
              </div>
            ) : (
              <div key={d.date} role="gridcell">
                <Link
                  href={d.date === today ? "/" : `/day/${d.date}`}
                  aria-label={`${d.date}: ${d.status}. Edit`}
                  className={cn(cell, "h-full transition-transform hover:ring-1 hover:ring-accent active:scale-90")}
                >
                  {dayOfMonth(d.date)}
                </Link>
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <StreakLegend />
          <span className="text-[13px] text-muted">
            {trainedInMonth} trained · {missedInMonth} missed
          </span>
        </div>
        <p className="mt-3 text-[13px] text-muted">Tap a day to see or fix what you logged.</p>
      </Card>
    </div>
  );
}
