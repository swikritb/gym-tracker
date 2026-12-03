"use client";

import { useEffect, useMemo, useRef } from "react";

/** Debounces calls per key (e.g. per exercise), so typing in one row never cancels another. */
export function useKeyedDebounce<A extends unknown[]>(fn: (key: string, ...args: A) => void, delay: number) {
  const fnRef = useRef(fn);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    fnRef.current = fn;
  });

  useEffect(() => {
    const map = timers.current;
    return () => map.forEach(clearTimeout);
  }, []);

  return useMemo(
    () => ({
      schedule(key: string, ...args: A) {
        const t = timers.current.get(key);
        if (t) clearTimeout(t);
        timers.current.set(
          key,
          setTimeout(() => {
            timers.current.delete(key);
            fnRef.current(key, ...args);
          }, delay),
        );
      },
      cancel(key: string) {
        const t = timers.current.get(key);
        if (t) clearTimeout(t);
        timers.current.delete(key);
      },
    }),
    [delay],
  );
}
