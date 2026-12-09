"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatKg } from "@/lib/format";

/** `detail` is extra text for the tooltip, e.g. "× 8 reps". */
export type ChartPoint = { label: string; value: number; detail?: string };

const W = 640;
const H = 212;
const TOP = 16;
const BOTTOM = 196;
const PAD_X = 12;

/**
 * Lightweight responsive SVG line chart (no chart library needed for one series).
 * Highlights the personal best with a pulsing marker. Tap or drag across it
 * (or use the arrow keys) to read any point's date and value.
 */
export function LineChart({ points, highlight, ariaLabel }: { points: ChartPoint[]; highlight: number; ariaLabel: string }) {
  const [active, setActive] = useState<number | null>(null);
  if (points.length === 0) return null;
  const values = points.map((p) => p.value);
  const lo = Math.max(0, Math.floor((Math.min(...values) - 2.5) / 5) * 5);
  const hi = Math.max(lo + 5, Math.ceil((Math.max(...values) + 2.5) / 5) * 5);
  const x = (i: number) => (points.length === 1 ? W / 2 : PAD_X + (i * (W - PAD_X * 2)) / (points.length - 1));
  const y = (v: number) => TOP + (1 - (v - lo) / (hi - lo)) * (BOTTOM - TOP);

  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join(" ");
  const area = `${line} L${x(points.length - 1).toFixed(1)} ${BOTTOM} L${x(0).toFixed(1)} ${BOTTOM} Z`;
  const step = (hi - lo) / 3;
  const ticks = [hi, hi - step, lo + step, lo];
  const hx = x(highlight).toFixed(1);
  const hy = y(points[highlight]?.value ?? 0).toFixed(1);
  const xLabels = pickLabels(points);
  const current = active !== null && active < points.length ? active : null;

  const indexAt = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * W;
    if (points.length === 1) return 0;
    return Math.max(0, Math.min(points.length - 1, Math.round(((svgX - PAD_X) / (W - PAD_X * 2)) * (points.length - 1))));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const from = current ?? (e.key === "ArrowLeft" ? points.length : -1);
      setActive(Math.max(0, Math.min(points.length - 1, from + (e.key === "ArrowLeft" ? -1 : 1))));
    } else if (e.key === "Escape") setActive(null);
  };

  return (
    <div className="grid grid-cols-[34px_minmax(0,1fr)] gap-2">
      <div className="flex flex-col justify-between pt-2.5 pb-7 text-right font-mono text-[10.5px] text-muted" aria-hidden="true">
        {ticks.map((t, i) => (
          <span key={i}>{formatKg(t)}</span>
        ))}
      </div>
      <div
        className="relative touch-pan-y outline-none select-none focus-visible:ring-1 focus-visible:ring-accent/60"
        tabIndex={0}
        aria-label={`${ariaLabel}. Use the left and right arrow keys to read each point.`}
        onPointerDown={(e) => setActive(indexAt(e))}
        onPointerMove={(e) => {
          // Mouse: follow the cursor. Touch: follow the finger while it's down.
          if (e.pointerType === "mouse" || e.buttons) setActive(indexAt(e));
        }}
        // A touch that turns into a page scroll: hide the tooltip.
        onPointerCancel={() => setActive(null)}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") setActive(null);
        }}
        onKeyDown={onKey}
        onBlur={() => setActive(null)}
      >
        {current !== null && (
          <div
            role="status"
            className="pointer-events-none absolute -top-2 z-10 -translate-y-full rounded-[3px] border border-line-strong bg-surface-solid px-2.5 py-1.5 text-center whitespace-nowrap shadow-lg"
            style={{
              left: `${(x(current) / W) * 100}%`,
              transform: `translate(${current === 0 && points.length > 1 ? "-12%" : current === points.length - 1 && points.length > 1 ? "-88%" : "-50%"}, -100%)`,
            }}
          >
            <span className="block font-display text-lg leading-tight tabular-nums">
              {formatKg(points[current]!.value)} <span className="text-[13px] text-muted">kg</span>
            </span>
            <span className="block text-[12px] text-muted">
              {points[current]!.label}
              {points[current]!.detail ? ` · ${points[current]!.detail}` : ""}
            </span>
          </div>
        )}
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" className="block h-auto w-full overflow-visible text-accent">
          <defs>
            <linearGradient id="chart-fade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[TOP, 76, 136].map((gy) => (
            <line key={gy} x1="0" x2={W} y1={gy} y2={gy} stroke="rgb(232 240 224 / 0.08)" strokeDasharray="2 4" />
          ))}
          <line x1="0" x2={W} y1={BOTTOM} y2={BOTTOM} stroke="rgb(232 240 224 / 0.08)" />
          <path d={area} fill="url(#chart-fade)" className="transition-[d] duration-700 ease-out-expo" />
          <path
            d={line}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            className="transition-[d] duration-700 ease-out-expo"
          />
          <circle cx={hx} cy={hy} r="5" fill="none" stroke="currentColor" className="origin-center animate-ping-soft [transform-box:fill-box]" />
          <circle cx={hx} cy={hy} r="5" fill="currentColor" />
          {current !== null && (
            <g>
              <line
                x1={x(current)}
                x2={x(current)}
                y1={TOP}
                y2={BOTTOM}
                stroke="currentColor"
                strokeOpacity="0.45"
                strokeDasharray="3 3"
                vectorEffect="non-scaling-stroke"
              />
              <circle
                cx={x(current)}
                cy={y(points[current]!.value)}
                r="6"
                fill="var(--color-bg)"
                stroke="currentColor"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          )}
        </svg>
        <div className="mt-1.5 flex justify-between font-mono text-[10.5px] text-muted" aria-hidden="true">
          {xLabels.map((l, i) => (
            <span key={i}>{l}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

function pickLabels(points: ChartPoint[]): string[] {
  if (points.length <= 4) return points.map((p) => p.label);
  const n = points.length - 1;
  return [0, Math.round(n / 3), Math.round((2 * n) / 3), n].map((i) => points[i]!.label);
}
