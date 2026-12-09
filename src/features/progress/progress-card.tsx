"use client";

import Link from "next/link";
import { useState } from "react";
import { LineChart } from "@/components/charts/line-chart";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { formatKg } from "@/lib/format";
import type { LiftSeries } from "@/features/dashboard/data";

export function ProgressCard({ lifts }: { lifts: LiftSeries[] }) {
  // Remember the chosen exercise by id: `lifts` is re-sorted after every tick.
  const [selectedId, setSelectedId] = useState<string>();
  const lift = lifts.find((l) => l.id === selectedId) ?? lifts[0];

  return (
    <Card aria-labelledby="prog-h" className="animate-rise md:col-span-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="prog-h" className="text-lg font-semibold sm:text-xl">
          <Link href={lift ? `/progress?exercise=${lift.id}` : "/progress"} className="hover:text-accent">
            Progress
          </Link>
        </h2>
        {lifts.length > 1 && (
          <div
            className="-mx-5 flex w-[calc(100%+2.5rem)] gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] fade-x sm:mx-0 sm:w-auto sm:flex-wrap sm:px-0"
            role="group"
            aria-label="Choose exercise"
          >
            {lifts.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setSelectedId(l.id)}
                aria-pressed={l.id === lift?.id}
                className={cn(
                  "h-10 max-w-56 shrink-0 truncate rounded-[2px] border px-3.5 text-[13px] transition-colors",
                  l.id === lift?.id ? "border-accent bg-accent text-on-accent" : "border-line-strong text-muted hover:text-text",
                )}
              >
                {l.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {!lift ? (
        <EmptyProgress />
      ) : (
        <>
          <div className="mb-4 grid max-w-sm grid-cols-2 gap-4">
            <Stat label="Latest" value={lift.points.at(-1)!.weightKg} />
            <Stat label="Personal best" value={lift.bestKg} accent />
          </div>
          <LineChart
            points={lift.points.map((p) => ({ label: p.label, value: p.weightKg, detail: p.reps ? `× ${p.reps} reps` : undefined }))}
            highlight={lift.bestIndex}
            ariaLabel={`${lift.name}: ${formatKg(lift.points[0]!.weightKg)} kg to ${formatKg(lift.points.at(-1)!.weightKg)} kg over the last ${lift.points.length} sessions`}
          />
          {lift.points.length === 1 && <p className="mt-2 text-[13px] text-muted">Log {lift.name} again to see a trend line.</p>}
          <table className="mt-5 w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-line">
                <th className="label py-2 text-left font-normal">Date</th>
                <th className="label py-2 text-right font-normal">Weight</th>
                <th className="label py-2 text-right font-normal">Reps</th>
              </tr>
            </thead>
            <tbody>
              {lift.points
                .slice(-3)
                .reverse()
                .map((p) => (
                  <tr key={p.date} className="border-b border-line last:border-0">
                    <td className="py-3">
                      {p.label}
                      {p.isPr && <span className="ml-2 rounded-[2px] bg-accent px-1.5 py-0.5 font-mono text-[10px] text-on-accent">PR</span>}
                    </td>
                    <td className="py-3 text-right tabular-nums">{formatKg(p.weightKg)} kg</td>
                    <td className="py-3 text-right tabular-nums">{p.reps ?? "—"}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </>
      )}
    </Card>
  );
}

function Stat({ label, value, accent }: { label: string; value: number; accent?: boolean }) {
  return (
    <div>
      <div className="label">{label}</div>
      <div className={cn("mt-1 font-display text-[28px] tabular-nums whitespace-nowrap sm:text-[32px]", accent && "text-accent")}>
        {formatKg(value)}
        <small className="ml-1 font-mono text-[13px] font-normal text-muted">kg</small>
      </div>
    </div>
  );
}

function EmptyProgress() {
  return (
    <div className="rounded-[3px] border border-dashed border-line-strong px-5 py-10 text-center">
      <p className="font-semibold">No progress to show yet</p>
      <p className="mt-1 text-sm text-muted">Tick off exercises in today’s workout and your weights will chart here.</p>
    </div>
  );
}
