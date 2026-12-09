"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { LineChart } from "@/components/charts/line-chart";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { exerciseStats, liftPoints } from "@/features/local/derive";
import { LocalGate } from "@/features/local/local-gate";
import type { Replica } from "@/features/local/types";
import { formatShort } from "@/lib/dates";
import { formatKg } from "@/lib/format";

/** The Progress page, from the phone's copy of the data (works offline). */
export function ProgressView() {
  const fallback = <PageSkeleton label="Loading progress" />;
  return (
    <Suspense fallback={fallback}>
      <LocalGate fallback={fallback}>{(r) => <Progress replica={r} />}</LocalGate>
    </Suspense>
  );
}

function Progress({ replica }: { replica: Replica }) {
  const param = useSearchParams().get("exercise") ?? undefined;
  const [showAll, setShowAll] = useState(false);
  const points = useMemo(() => liftPoints(replica), [replica]);
  const byId = new Map(replica.exercises.map((e) => [e.id, e]));
  const exercises = exerciseStats(replica, points).flatMap((s) => byId.get(s.exerciseId) ?? []);

  if (exercises.length === 0) {
    return (
      <Card className="text-center">
        <p className="py-6 font-semibold">Nothing logged yet</p>
        <p className="pb-6 text-sm text-muted">Tick off exercises on the Home screen and they’ll show up here.</p>
      </Card>
    );
  }

  const requested = typeof param === "string" ? param : undefined;
  const current = exercises.find((e) => e.id === requested) ?? exercises[0]!;
  const history = points.get(current.id) ?? [];
  const chartPoints = history.slice(-30);
  let best = 0;
  chartPoints.forEach((p, i) => {
    if (p.weightKg >= chartPoints[best]!.weightKg) best = i;
  });
  const allTimeBest = Math.max(...history.map((h) => h.weightKg));
  const first = history[0]!;
  const latest = history.at(-1)!;
  const prCount = history.filter((h) => h.isPr).length;
  // The 6 most recent exercises (plus the one open), the rest a tap away: no wall of chips before the chart.
  const FEW = 6;
  const shown = showAll ? exercises : exercises.filter((e, i) => i < FEW || e.id === current.id);
  const thisYear = String(new Date().getFullYear());

  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Exercises" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] fade-x sm:mx-0 sm:flex-wrap sm:px-0">
        {shown.map((e) => (
          <Link
            key={e.id}
            href={`/progress?exercise=${e.id}`}
            scroll={false}
            aria-current={e.id === current.id ? "page" : undefined}
            className={cn(
              "block h-11 max-w-56 shrink-0 truncate rounded-[2px] border px-3.5 text-[13px] leading-[42px] transition-colors",
              e.id === current.id ? "border-accent bg-accent text-on-accent" : "border-line-strong text-muted hover:text-text",
            )}
          >
            {e.name}
          </Link>
        ))}
        {exercises.length > FEW && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            aria-expanded={showAll}
            className="h-11 shrink-0 rounded-[2px] px-3 text-[13px] text-muted underline-offset-4 hover:text-accent hover:underline"
          >
            {showAll ? "Fewer" : `All ${exercises.length} exercises`}
          </button>
        )}
      </nav>

      <Card aria-labelledby="ex-h">
        <h2 id="ex-h" className="mb-4 text-xl font-semibold wrap-anywhere">
          {current.name}
        </h2>
        <dl className="mb-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat label="Latest" value={`${formatKg(latest.weightKg)} kg`} />
          <Stat label="Personal best" value={`${formatKg(allTimeBest)} kg`} accent />
          <Stat label="Since start" value={`${latest.weightKg >= first.weightKg ? "+" : "−"}${formatKg(Math.abs(latest.weightKg - first.weightKg))} kg`} />
          <Stat label="Sessions" value={String(history.length)} />
        </dl>
        <LineChart
          points={chartPoints.map((p) => ({ label: formatShort(p.date), value: p.weightKg, detail: p.reps ? `× ${p.reps} reps` : undefined }))}
          highlight={best}
          ariaLabel={`${current.name} weight over the last ${chartPoints.length} sessions`}
        />
        {chartPoints.length < 3 && <p className="mt-2 text-[13px] text-muted">A trend shows after 3 sessions of {current.name}.</p>}
      </Card>

      <Card aria-labelledby="hist-h">
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <h2 id="hist-h" className="text-lg font-semibold">
            History
          </h2>
          <span className="text-[13px] text-muted">
            {history.length} {history.length === 1 ? "session" : "sessions"} · {prCount} {prCount === 1 ? "PR" : "PRs"}
          </span>
        </div>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-line">
              <th className="label py-2 text-left font-normal">Date</th>
              <th className="label py-2 text-right font-normal">Weight</th>
              <th className="label py-2 text-right font-normal">Reps</th>
            </tr>
          </thead>
          <tbody>
            {[...history].reverse().map((p) => (
              <tr key={p.date} className="border-b border-line last:border-0">
                <td className="py-3">
                  {formatShort(p.date)}
                  {p.date.slice(0, 4) !== thisYear && <span className="text-muted"> {p.date.slice(0, 4)}</span>}
                  {p.isPr && <span className="ml-2 rounded-[2px] bg-accent px-1.5 py-0.5 font-mono text-[10px] text-on-accent">PR</span>}
                </td>
                <td className="py-3 text-right tabular-nums">{formatKg(p.weightKg)} kg</td>
                <td className="py-3 text-right tabular-nums">{p.reps ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div>
      <dt className="label">{label}</dt>
      <dd className={cn("mt-1 font-display text-2xl tabular-nums sm:text-[28px]", accent && "text-accent")}>{value}</dd>
    </div>
  );
}
