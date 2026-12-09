"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Phase = "idle" | "loading" | "done";

/**
 * Thin bar across the top while a page is loading: starts when a link to
 * another page is tapped, fills on arrival. Most pages open at once (they're
 * drawn from the data on the phone), so it only shows if loading takes more
 * than a moment.
 */
export function PageLoader() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [phase, setPhase] = useState<Phase>("idle");
  const [width, setWidth] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms));

  // A tap on a link to another page of the app.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || !a.href || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const to = new URL(a.href, location.href);
      if (to.origin !== location.origin || (to.pathname === location.pathname && to.search === location.search)) return;
      clear();
      // Quick loads never show the bar.
      later(() => {
        setPhase("loading");
        setWidth(15);
        later(() => setWidth(60), 120);
        later(() => setWidth(85), 1200);
      }, 150);
      later(() => setPhase("idle"), 15_000); // never stuck
    };
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      clear();
    };
  }, []);

  // Arrived.
  useEffect(() => {
    clear();
    later(() => {
      setWidth(100);
      setPhase((p) => (p === "loading" ? "done" : "idle"));
      later(() => {
        setPhase("idle");
        setWidth(0);
      }, 300);
    }, 0);
  }, [pathname, search]);

  if (phase === "idle") return null;
  return (
    <div
      role="progressbar"
      aria-label="Loading page"
      aria-busy={phase === "loading"}
      className="pointer-events-none fixed inset-x-0 top-[env(safe-area-inset-top)] z-[60] h-0.5"
    >
      <div
        className="h-full bg-accent shadow-[0_0_10px_var(--color-accent)] transition-[width,opacity] duration-300 ease-out"
        style={{ width: `${width}%`, opacity: phase === "done" ? 0 : 1 }}
      />
    </div>
  );
}
