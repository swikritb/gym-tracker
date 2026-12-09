import Link from "next/link";
import { CalendarIcon, ShieldIcon } from "@/components/icons";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatLong } from "@/lib/dates";
import { BodyWeightCard } from "@/features/body/body-weight-card";
import { ProgressCard } from "@/features/progress/progress-card";
import { StreakCard } from "@/features/streak/streak-card";
import { TodayWorkout } from "@/features/workout/today-workout";
import { getDashboardData } from "./data";
import { RecentPRs } from "./recent-prs";
import { WeekStrip } from "./week-strip";

function greeting(timezone: string) {
  const hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: timezone }).format(new Date()));
  return hour < 5 ? "Late one" : hour < 12 ? "Morning" : hour < 18 ? "Afternoon" : "Evening";
}

export async function Dashboard() {
  const data = await getDashboardData();
  const name = data.profile.displayName?.split(" ")[0];
  const nextStreak = data.streak.todayPending ? data.streak.current + 1 : data.streak.current;

  return (
    <>
      <header className="mb-6 animate-rise md:mb-8">
        <p className="label mb-3">{formatLong(data.today)}</p>
        <h1 className="font-display text-[clamp(38px,9vw,58px)]">{data.isRestDay ? "Rest day." : <>{data.todayTitle} day.</>}</h1>
        <p className="mt-2.5 text-[15px] text-muted">
          {greeting(data.profile.timezone)}
          {name ? `, ${name}` : ""}.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
        <Card aria-labelledby="today-h" className="animate-rise md:col-span-12 lg:col-span-8">
          {!data.hasRoutine ? (
            <SetupRoutine />
          ) : data.isRestDay ? (
            <RestDay next={data.nextWorkout} />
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
        <Link href="/routine" className="text-[13px] text-muted underline-offset-4 hover:text-accent hover:underline">
          or plan the whole week
        </Link>
      </div>
    </div>
  );
}

function RestDay({ next }: { next: { short: string; label: string; count: number } | null }) {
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
    </div>
  );
}
