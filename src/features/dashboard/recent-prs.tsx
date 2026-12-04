import { TrophyIcon } from "@/components/icons";
import { Card } from "@/components/ui/card";
import { formatKg } from "@/lib/format";
import type { DashboardData } from "./data";

export function RecentPRs({ records }: Pick<DashboardData, "records">) {
  return (
    <Card aria-labelledby="pr-h" className="animate-rise [animation-delay:320ms] md:col-span-4">
      <h2 id="pr-h" className="mb-2 text-lg font-semibold sm:text-xl">
        Recent PRs
      </h2>
      {records.length === 0 ? (
        <div className="flex items-center gap-3 py-4 text-sm text-muted">
          <TrophyIcon size={22} className="shrink-0" />
          Lift heavier than your best on any exercise and it shows up here.
        </div>
      ) : (
        <ul>
          {records.map((r) => (
            <li key={`${r.exerciseId}-${r.date}`} className="flex items-center justify-between gap-3 border-b border-line py-3.5 last:border-0">
              <div className="min-w-0">
                <div className="truncate font-semibold">{r.name}</div>
                <div className="text-[12.5px] text-muted">{r.label}</div>
              </div>
              <div className="text-right">
                <div className="font-display text-lg whitespace-nowrap tabular-nums">{formatKg(r.weightKg)} kg</div>
                <div className="font-mono text-[11px] text-accent">+{formatKg(r.weightKg - r.previousKg)} kg</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
