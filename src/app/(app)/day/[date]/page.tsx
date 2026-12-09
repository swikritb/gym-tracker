import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/icons";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Card } from "@/components/ui/card";
import { addDays, formatShort, isValidDate, todayIn, WEEKDAY_LONG, WEEKDAY_SHORT, weekdayOf } from "@/lib/dates";
import { getDayData } from "@/features/day/data";
import { TodayWorkout } from "@/features/workout/today-workout";
import { getProfile } from "@/services/profile";
import type { Weekday } from "@/types/domain";

export const metadata: Metadata = { title: "Edit day" };

/** Edit what was logged on a past day: sets, weights, reps and ticks. */
export default function DayPage({ params, searchParams }: PageProps<"/day/[date]">) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading day" />}>
      <Day params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Day({ params, searchParams }: Pick<PageProps<"/day/[date]">, "params" | "searchParams">) {
  const [{ date }, { from }] = await Promise.all([params, searchParams]);
  if (!isValidDate(date)) notFound();
  const profile = await getProfile();
  const today = todayIn(profile.timezone);
  // Today is edited on Home; the future can't be logged.
  if (date >= today) redirect("/");

  const fromWeekday = typeof from === "string" && /^[0-6]$/.test(from) ? (Number(from) as Weekday) : undefined;
  const data = await getDayData(date, fromWeekday);
  const next = addDays(date, 1);
  const nextHref = next === today ? "/" : `/day/${next}`;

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
            href={`/day/${addDays(date, -1)}`}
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
            userId={profile.id}
            date={date}
            timezone={profile.timezone}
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
                {WEEKDAY_LONG[weekdayOf(date)]} was a rest day.
                {data.trainingDays.length > 0 ? " Trained anyway? Pick the workout you did:" : " Add exercises in Routine to log a workout."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {data.trainingDays.map((d) => (
                <Link
                  key={d.weekday}
                  href={`/day/${date}?from=${d.weekday}`}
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
