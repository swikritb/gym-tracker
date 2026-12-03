"use client";

import { useEffect, useMemo, useRef } from "react";

type Pending = { timer: ReturnType<typeof setTimeout>; run: () => void };

/**
 * Debounces calls per key (e.g. per exercise), so typing in one row never cancels another.
 * Pending calls are flushed (not dropped) on unmount and when the app is hidden, so
 * leaving the page or closing the app right after typing still saves.
 */
export function useKeyedDebounce<A extends unknown[]>(fn: (key: string, ...args: A) => void, delay: number) {
  const fnRef = useRef(fn);
  const pending = useRef(new Map<string, Pending>());

  useEffect(() => {
    fnRef.current = fn;
  });

  useEffect(() => {
    const map = pending.current;
    const flush = () => {
      for (const { timer, run } of [...map.values()]) {
        clearTimeout(timer);
        run();
      }
    };
    // Phones background or close an installed app without unmounting it.
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      flush();
    };
  }, []);

  return useMemo(
    () => ({
      schedule(key: string, ...args: A) {
        const map = pending.current;
        const prev = map.get(key);
        if (prev) clearTimeout(prev.timer);
        const run = () => {
          map.delete(key);
          fnRef.current(key, ...args);
        };
        map.set(key, { timer: setTimeout(run, delay), run });
      },
      cancel(key: string) {
        const prev = pending.current.get(key);
        if (prev) clearTimeout(prev.timer);
        pending.current.delete(key);
      },
    }),
    [delay],
  );
}
