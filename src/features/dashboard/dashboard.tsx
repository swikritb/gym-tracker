"use client";

import Link from "next/link";
import { useMemo } from "react";
import { CalendarIcon } from "@/components/icons";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatLong } from "@/lib/dates";
import { BodyWeightCard } from "@/features/body/body-weight-card";
import { ProgressCard } from "@/features/progress/progress-card";
import { StreakCard } from "@/features/streak/streak-card";
import { TodayWorkout } from "@/features/workout/today-workout";
import { InstallCard } from "@/features/pwa/install-card";
import { dashboard } from "@/features/local/derive";
import { LocalGate, useToday } from "@/features/local/local-gate";
import type { Replica } from "@/features/local/types";
import { DashboardSkeleton } from "./dashboard-skeleton";
import { RecentPRs } from "./recent-prs";
import { RestDay } from "./rest-day";
import { WeekStrip } from "./week-strip";

function greeting(timezone: string) {
  const hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: timezone }).format(new Date()));
  return hour < 5 ? "Late one" : hour < 12 ? "Morning" : hour < 18 ? "Afternoon" : "Evening";
}

/** Home: worked out on the phone from its copy of the data, so it opens (and is right) offline. */
export function Dashboard() {
  return <LocalGate fallback={<DashboardSkeleton />}>{(r) => <DashboardBody replica={r} />}</LocalGate>;
}

function DashboardBody({ replica }: { replica: Replica }) {
  const today = useToday(replica.profile.timezone);
  const data = useMemo(() => dashboard(replica, today), [replica, today]);
  const name = data.profile.displayName?.split(" ")[0];
  const nextStreak = data.streak.todayPending ? data.streak.current + 1 : data.streak.current;

  return (
    <>
      <header className="mb-4 animate-rise md:mb-8">
        <p className="label mb-2 md:mb-3">{formatLong(data.today)}</p>
        <h1 className="font-display text-[clamp(30px,8vw,58px)] wrap-break-word">
          {data.finished ? "Done for today." : data.isRestDay ? "Rest day." : <>{data.todayTitle} day.</>}
        </h1>
        <p className="mt-1.5 text-sm text-muted md:mt-2.5 md:text-[15px]">
          {greeting(data.profile.timezone)}
          {name ? `, ${name}` : ""}.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
        <Card aria-labelledby="today-h" className="animate-rise md:col-span-12 lg:col-span-8">
          {!data.hasRoutine ? (
            <SetupRoutine />
          ) : data.isRestDay ? (
            <RestDay
              key={data.today}
              date={data.today}
              timezone={data.profile.timezone}
              options={data.restOptions}
              initialPick={data.restPick}
              finished={data.finished}
              nextStreak={nextStreak}
              next={data.nextWorkout}
            />
          ) : (
            <TodayWorkout
              key={data.today}
              date={data.today}
              timezone={data.profile.timezone}
              title={data.todayTitle}
              initial={data.exercises}
              initiallyFinished={data.finished}
              nextStreak={nextStreak}
            />
          )}
        </Card>
        <div className="grid gap-4 md:col-span-12 md:grid-cols-2 lg:col-span-4 lg:grid-cols-1 lg:content-start">
          <StreakCard streak={data.streak} strip={data.strip} />
          <BodyWeightCard stats={data.bodyWeight} today={data.today} />
        </div>
        <InstallCard variant="banner" />
        <WeekStrip week={data.week} />
        <ProgressCard lifts={data.lifts} />
        <RecentPRs records={data.records} />
      </div>
    </>
  );
}

function SetupRoutine() {
  return (
    <div className="flex flex-col items-start gap-4 py-4">
      <span className="grid size-12 place-items-center rounded-[3px] border border-accent/55 text-accent">
        <CalendarIcon size={24} />
      </span>
      <div>
        <h2 id="today-h" className="text-xl font-semibold">
          Set up today’s workout
        </h2>
        <p className="mt-1 max-w-md text-sm text-muted">
          Pick the exercises you’re doing today and start logging. Plan the rest of the week any time in Routine.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Link href="/welcome" className={buttonClass("accent")}>
          Pick today’s exercises
        </Link>
        <Link href="/routine" className="inline-flex min-h-11 items-center text-[13px] text-muted underline-offset-4 hover:text-accent hover:underline">
          or plan the whole week
        </Link>
      </div>
    </div>
  );
}
