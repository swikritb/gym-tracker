"use client";

import { useEffect } from "react";

/**
 * Keeps the screen from sleeping while `active` (e.g. during a workout, so the
 * phone doesn't lock between sets). The browser drops the lock whenever the
 * app is hidden, so it's taken again when the app comes back into view.
 * Does nothing where unsupported.
 */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (cancelled) void next.release();
        else lock = next;
      } catch {
        // denied (e.g. battery saver): the screen just sleeps as usual
      }
    };
    void acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release();
    };
  }, [active]);
}
