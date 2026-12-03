import Link from "next/link";
import { CheckIcon } from "@/components/icons";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { cn } from "@/components/ui/cn";
import type { DashboardData } from "./data";

export function WeekStrip({ week }: Pick<DashboardData, "week">) {
  return (
    <Card aria-labelledby="week-h" className="animate-rise [animation-delay:200ms] md:col-span-12">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id="week-h" className="text-lg font-semibold sm:text-xl">
          This week
        </h2>
        <Link href="/routine" className="text-[13px] text-muted underline-offset-4 hover:text-accent hover:underline">
          Edit routine
        </Link>
      </div>
      {/* Swipeable on phones, 7 columns on larger screens */}
      <ol className="-mx-5 flex snap-x snap-mandatory gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-7 sm:overflow-visible sm:px-0">
        {week.map((d) => (
          <li
            key={d.weekday}
            className={cn(
              "flex min-w-[92px] shrink-0 snap-start flex-col gap-2.5 rounded-[3px] border border-line bg-surface-solid/50 p-3.5 sm:min-w-0",
              d.isRest && "hatch-soft",
              d.isToday && "border-accent shadow-[inset_0_0_0_1px_var(--color-accent)]",
            )}
          >
            <div className="flex h-[22px] items-center justify-between">
              <span className="label">{d.short}</span>
              {d.status === "trained" && (
                <span className="grid size-5 place-items-center rounded-full bg-accent text-on-accent" aria-label="Done">
                  <CheckIcon size={12} />
                </span>
              )}
              {d.isToday && d.status !== "trained" && <Chip tone="accent">Today</Chip>}
            </div>
            <span className={cn("font-semibold", d.isRest && "text-muted")}>{d.label}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}
