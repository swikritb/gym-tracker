"use client";

import Link from "next/link";
import { useSyncExternalStore, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { todayIn } from "@/lib/dates";
import { refresh, useLocal, useLocalStatus } from "./store";
import type { Replica } from "./types";

/**
 * Renders `children` with the user's data once it's on the phone. Until then:
 * the skeleton, or — first visit with no signal — a short explanation.
 */
export function LocalGate({ fallback, children }: { fallback: ReactNode; children: (data: Replica) => ReactNode }) {
  const data = useLocal();
  const status = useLocalStatus();
  if (data) return children(data);
  if (status.error === "signed-out") {
    return (
      <Card className="max-w-xl">
        <p className="font-semibold">You’re signed out</p>
        <Link href="/login" className="mt-3 inline-flex min-h-11 items-center text-sm text-accent underline-offset-4 hover:underline">
          Sign in
        </Link>
      </Card>
    );
  }
  if (status.error) {
    return (
      <Card className="max-w-xl">
        <p className="font-semibold">{status.error === "offline" ? "No connection" : "Couldn’t load your data"}</p>
        <p className="mt-1 text-sm text-muted">
          {status.error === "offline"
            ? "Open RepsLift once while online — after that it works offline."
            : "Something went wrong on our side. Try again in a moment."}
        </p>
        <Button variant="ghost" className="mt-4" onClick={() => void refresh(true)}>
          Try again
        </Button>
      </Card>
    );
  }
  return fallback;
}

const clockListeners = new Set<() => void>();

/** Check the date now (e.g. a tap just after midnight), instead of at the next 30 s tick. */
export function tickClock() {
  clockListeners.forEach((l) => l());
}

function subscribeClock(cb: () => void) {
  clockListeners.add(cb);
  const timer = setInterval(cb, 30_000);
  document.addEventListener("visibilitychange", cb);
  window.addEventListener("focus", cb);
  return () => {
    clockListeners.delete(cb);
    clearInterval(timer);
    document.removeEventListener("visibilitychange", cb);
    window.removeEventListener("focus", cb);
  };
}

/** Today in the user's timezone; updates at midnight and when the app comes back into view. */
export function useToday(timezone: string) {
  return useSyncExternalStore(
    subscribeClock,
    () => todayIn(timezone),
    () => todayIn(timezone),
  );
}
