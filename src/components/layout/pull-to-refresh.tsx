"use client";

import { buzz } from "@/lib/haptics";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { cn } from "@/components/ui/cn";
import { refresh } from "@/features/local/store";

const TRIGGER = 72; // px pulled (after resistance) to refresh
const MAX = 110;

/**
 * Pull down from the top of the page to reload its data — the installed app
 * has no browser refresh button. Touch only; ignored while a sheet is open
 * or when the page isn't scrolled to the top.
 */
export function PullToRefresh() {
  const router = useRouter();
  const [pull, setPull] = useState(0);
  const [refreshing, startRefresh] = useTransition();
  const start = useRef<{ x: number; y: number } | null>(null);
  const pullRef = useRef(0);

  useEffect(() => {
    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t || e.touches.length > 1 || window.scrollY > 0 || document.querySelector("dialog[open]")) return;
      start.current = { x: t.clientX, y: t.clientY };
    };
    const onMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!start.current || !t) return;
      const dy = t.clientY - start.current.y;
      const dx = Math.abs(t.clientX - start.current.x);
      if (dy <= 0 || dx > dy || window.scrollY > 0) {
        start.current = dy < 0 || dx > dy ? null : start.current; // scrolling up or sideways: not a pull
        pullRef.current = 0;
        setPull(0);
        return;
      }
      const distance = Math.min(MAX, dy * 0.5);
      if (pullRef.current < TRIGGER && distance >= TRIGGER) buzz(8); // "let go to refresh"
      pullRef.current = distance;
      setPull(distance);
    };
    const onEnd = () => {
      if (!start.current) return;
      start.current = null;
      if (pullRef.current >= TRIGGER)
        startRefresh(async () => {
          router.refresh();
          await refresh(true); // the screens read the phone's copy: get the latest
        });
      pullRef.current = 0;
      setPull(0);
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [router]);

  const visible = refreshing || pull > 8;
  const ready = pull >= TRIGGER;
  return (
    <div
      aria-hidden={!refreshing}
      className="pointer-events-none fixed inset-x-0 top-0 z-40 flex justify-center pt-[env(safe-area-inset-top)] md:hidden"
      style={{
        transform: `translateY(${refreshing ? 16 : pull - 40}px)`,
        opacity: visible ? 1 : 0,
        transition: pull ? "none" : "transform 200ms, opacity 200ms",
      }}
    >
      <span
        role={refreshing ? "status" : undefined}
        aria-label={refreshing ? "Refreshing" : undefined}
        className={cn(
          "grid size-9 place-items-center rounded-full border bg-surface-solid shadow-lg",
          ready || refreshing ? "border-accent text-accent" : "border-line-strong text-muted",
        )}
      >
        <svg
          viewBox="0 0 24 24"
          className={cn("size-4.5", refreshing && "animate-spin")}
          style={refreshing ? undefined : { transform: `rotate(${pull * 3}deg)` }}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
          <path d="M21 3v5h-5" />
        </svg>
      </span>
    </div>
  );
}
