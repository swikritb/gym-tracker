import Link from "next/link";
import { ChevronRightIcon, FlameIcon } from "@/components/icons";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { CountUp } from "@/components/ui/count-up";
import type { DashboardData } from "@/features/local/derive";
import type { DayStatus } from "@/types/domain";

export const STATUS_CELL: Record<DayStatus, string> = {
  trained: "bg-accent",
  rest: "hatch border border-text/18",
  missed: "border border-missed",
  today: "border border-dashed border-accent bg-accent/16",
  future: "border border-line",
  // Faint fill, no outline: clearly not a day that counted (empty outlines read as missed).
  before: "bg-text/5",
};

const STATUS_TEXT: Record<DayStatus, string> = {
  trained: "trained",
  rest: "rest day",
  missed: "missed",
  today: "today, not done yet",
  future: "upcoming",
  before: "before you joined",
};

export function StreakLegend({ className, before = false }: { className?: string; before?: boolean }) {
  return (
    <div className={cn("flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted", className)}>
      <span className="inline-flex items-center gap-1.5">
        <i className="inline-block size-2.5 rounded-[2px] bg-accent" />
        Trained
      </span>
      <span className="inline-flex items-center gap-1.5">
        <i className="hatch inline-block size-2.5 rounded-[2px] border border-text/18" />
        Rest day
      </span>
      <span className="inline-flex items-center gap-1.5">
        <i className="inline-block size-2.5 rounded-[2px] border border-missed" />
        Missed
      </span>
      {before && (
        <span className="inline-flex items-center gap-1.5">
          <i className="inline-block size-2.5 rounded-[2px] bg-text/5" />
          Before you joined
        </span>
      )}
    </div>
  );
}

export function StreakCard({ streak, strip }: Pick<DashboardData, "streak" | "strip">) {
  return (
    <Card aria-labelledby="streak-h" className="animate-rise">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id="streak-h" className="text-lg font-semibold sm:text-xl">
          <Link href="/streak" className="hover:text-accent">
            Streak
          </Link>
        </h2>
        {/* The calendar's way in on phones (it has no tab there). */}
        <Link href="/streak" className="-my-3 inline-flex min-h-11 items-center gap-1 text-[13px] text-muted hover:text-accent">
          Calendar <ChevronRightIcon size={14} />
        </Link>
      </div>

      <div className="flex items-end gap-3">
        <span className="font-display text-[92px] leading-[0.82] tracking-[-0.04em] tabular-nums sm:text-[112px]">
          <CountUp value={streak.current} />
        </span>
        <FlameIcon size={42} className="mb-1.5 text-accent drop-shadow-[0_0_14px_color-mix(in_srgb,var(--color-accent)_55%,transparent)]" />
        <span className="mb-1.5 ml-auto text-[13px] text-muted">
          Best {streak.longest} {streak.longest === 1 ? "day" : "days"}
        </span>
      </div>

      <div className="my-5 flex items-center" aria-hidden="true">
        <span className="h-2.5 w-px bg-accent/55" />
        <span className="h-px flex-1 origin-left animate-draw bg-accent/55" />
        <span className="label px-2.5 text-accent!">Days</span>
        <span className="h-px flex-1 origin-left animate-draw bg-accent/55" />
        <span className="h-2.5 w-px bg-accent/55" />
      </div>

      <ol className="grid grid-cols-14 gap-1" aria-label="Last 14 days">
        {strip.map((d) => (
          <li key={d.date} className="flex flex-col items-center gap-1.5" title={`${d.label} — ${STATUS_TEXT[d.status]}`}>
            <i className={cn("block aspect-[1/1.5] w-full rounded-[2px]", STATUS_CELL[d.status])} />
            <span className="font-mono text-[9.5px] text-muted">{d.letter}</span>
            <span className="sr-only">
              {d.label}: {STATUS_TEXT[d.status]}
            </span>
          </li>
        ))}
      </ol>
      <StreakLegend className="mt-3.5" before={strip.some((d) => d.status === "before")} />
      <p className="mt-5 border-t border-line pt-4 text-[13.5px] text-muted">
        {streak.current === 0 && streak.longest === 0
          ? "Finish your first workout to start your streak. Rest days never break it."
          : streak.todayPending
            ? `Train today to make it ${streak.current + 1}. Rest days never break your streak.`
            : "Rest days don’t break your streak — only skipping a planned workout does."}
      </p>
    </Card>
  );
}
