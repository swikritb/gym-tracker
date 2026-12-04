import Link from "next/link";
import { Card } from "@/components/ui/card";
import type { BodyWeightStats } from "@/lib/body-weight";
import { formatShort } from "@/lib/dates";
import { formatKg } from "@/lib/format";
import { BodyWeightForm } from "./body-weight-form";
import { WeightChange } from "./change";

/** Dashboard card: latest body weight, 7-day change and a one-tap "log today". */
export function BodyWeightCard({ stats, today }: { stats: BodyWeightStats; today: string }) {
  const { latest } = stats;
  return (
    <Card aria-labelledby="bw-h" className="animate-rise [animation-delay:160ms]">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="bw-h" className="text-lg font-semibold sm:text-xl">
          <Link href="/body" className="hover:text-accent">
            Body weight
          </Link>
        </h2>
        {latest && <span className="text-[13px] text-muted">{latest.date === today ? "Today" : formatShort(latest.date)}</span>}
      </div>
      {latest ? (
        <p className="mb-4 flex items-baseline gap-3">
          <span className="font-display text-[44px] leading-none tabular-nums">{formatKg(latest.weightKg)}</span>
          <span className="text-muted">kg</span>
          <span className="ml-auto text-sm">
            <WeightChange value={stats.change7} /> <span className="text-muted">· 7 days</span>
          </span>
        </p>
      ) : (
        <p className="mb-4 text-sm text-muted">Log your weight to see how it changes over time.</p>
      )}
      <BodyWeightForm compact today={today} latestKg={latest?.weightKg ?? null} />
    </Card>
  );
}
