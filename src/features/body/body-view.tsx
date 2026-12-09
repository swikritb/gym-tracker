"use client";

import { LineChart } from "@/components/charts/line-chart";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Card } from "@/components/ui/card";
import { LocalGate, useToday } from "@/features/local/local-gate";
import type { Replica } from "@/features/local/types";
import { bodyWeightStats } from "@/lib/body-weight";
import { formatShort } from "@/lib/dates";
import { formatKg } from "@/lib/format";
import { BodyWeightForm } from "./body-weight-form";
import { WeightChange } from "./change";
import { EntryList } from "./entry-list";

/** The Body page, from the phone's copy of the data (works offline). */
export function BodyView() {
  return <LocalGate fallback={<PageSkeleton label="Loading body weight" />}>{(r) => <Body replica={r} />}</LocalGate>;
}

function Body({ replica }: { replica: Replica }) {
  const today = useToday(replica.profile.timezone);
  const entries = replica.bodyWeights;
  const stats = bodyWeightStats(entries);
  const chart = entries.slice(-60);

  return (
    <div className="grid max-w-3xl gap-4">
      <Card aria-label="Log body weight">
        <BodyWeightForm today={today} latestKg={stats.latest?.weightKg ?? null} />
      </Card>

      {stats.latest ? (
        <>
          <Card aria-labelledby="bw-trend-h">
            <h2 id="bw-trend-h" className="sr-only">
              Trend
            </h2>
            <div className="mb-5 grid grid-cols-3 gap-3">
              <Stat label="Latest">
                {formatKg(stats.latest.weightKg)} <span className="text-base text-muted">kg</span>
              </Stat>
              <Stat label="7 days">
                <WeightChange value={stats.change7} empty="In a week" className={stats.change7 === null ? "font-sans text-sm" : undefined} />
              </Stat>
              <Stat label="30 days">
                <WeightChange value={stats.change30} empty="In a month" className={stats.change30 === null ? "font-sans text-sm" : undefined} />
              </Stat>
            </div>
            {chart.length === 1 && <p className="text-[13px] text-muted">Log your weight on another day to see a trend line.</p>}
            {chart.length > 1 && (
              <LineChart
                points={chart.map((e) => ({ label: formatShort(e.date), value: e.weightKg }))}
                highlight={chart.length - 1}
                ariaLabel={`Body weight from ${formatKg(chart[0]!.weightKg)} kg to ${formatKg(stats.latest.weightKg)} kg over the last ${chart.length} entries`}
              />
            )}
          </Card>

          <Card aria-labelledby="bw-history-h">
            <h2 id="bw-history-h" className="mb-3 text-lg font-semibold">
              History
            </h2>
            <p className="mb-3 text-[13px] text-muted">Tap an entry to change it.</p>
            <EntryList entries={entries.slice(-30).reverse()} />
            {entries.length < 3 && <p className="mt-3 text-[13px] text-muted">Weigh in a few times a week, same time of day, and a trend line appears.</p>}
          </Card>
        </>
      ) : (
        <Card>
          <p className="font-semibold">No entries yet</p>
          <p className="mt-1 text-sm text-muted">Weigh yourself at the same time of day — e.g. in the morning — for the most useful trend.</p>
        </Card>
      )}
    </div>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="label mb-1">{label}</p>
      <p className="font-display text-2xl tabular-nums sm:text-3xl">{children}</p>
    </div>
  );
}
