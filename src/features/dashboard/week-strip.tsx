import Link from "next/link";
import { CheckIcon } from "@/components/icons";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import type { DashboardData } from "@/features/local/derive";

export function WeekStrip({ week }: Pick<DashboardData, "week">) {
  return (
    <Card aria-labelledby="week-h" className="animate-rise md:col-span-12">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id="week-h" className="text-lg font-semibold sm:text-xl">
          This week
        </h2>
        <Link href="/routine" className="-my-3 inline-flex min-h-11 items-center text-[13px] text-muted underline-offset-4 hover:text-accent hover:underline">
          Edit routine
        </Link>
      </div>
      {/* Swipeable on phones, 7 columns on larger screens */}
      <ol className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-2 overflow-x-auto px-5 sm:scroll-px-0 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-7 sm:overflow-visible sm:px-0">
        {week.map((d) => {
          const past = d.status !== "future" && !d.isToday;
          const body = (
            <>
              <div className="flex h-[22px] min-w-0 items-center justify-between gap-1">
                <span className="label">{d.short}</span>
                {d.status === "trained" && (
                  <span className="grid size-4 shrink-0 place-items-center rounded-full bg-accent text-on-accent" aria-label="Done">
                    <CheckIcon size={10} />
                  </span>
                )}
                {d.isToday && d.status !== "trained" && <span className="size-2 shrink-0 rounded-full bg-accent" aria-label="Today" />}
              </div>
              {/* Long day names never spill out of a narrow column. */}
              <span className={cn("truncate text-[15px] font-semibold sm:text-xs md:text-sm lg:text-[15px]", d.isRest && "text-muted")} title={d.label}>
                {d.label}
              </span>
            </>
          );
          const box = cn(
            "flex min-w-[92px] shrink-0 flex-col gap-2.5 rounded-[3px] border border-line bg-surface-solid/50 p-3.5 sm:min-w-0 sm:p-2.5 lg:p-3.5",
            d.isRest && "hatch-soft",
            d.isToday && "border-accent shadow-[inset_0_0_0_1px_var(--color-accent)]",
          );
          return (
            <li key={d.weekday} className="flex shrink-0 snap-start sm:shrink">
              {/* Earlier days this week open for editing. */}
              {past ? (
                <Link
                  href={`/day?date=${d.date}`}
                  aria-label={`${d.short}: ${d.label}. Edit what you logged`}
                  className={cn(box, "w-full transition-[border-color,transform] hover:border-accent/60 active:scale-[0.97]")}
                >
                  {body}
                </Link>
              ) : (
                <div className={cn(box, "w-full")}>{body}</div>
              )}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
