"use client";

import { useEffect, useState } from "react";
import { useOnline } from "@/lib/use-online";
import { startSync, stopSync, useUnsynced } from "./sync";

/**
 * Starts the set-sync queue for the signed-in user on every app page, and
 * shows a slim bar at the top when offline (a small label if a save is slow).
 */
export function SyncStatus({ userId }: { userId: string }) {
  useEffect(() => {
    startSync(userId);
    return stopSync; // leaving the app pages (sign-out)
  }, [userId]);
  const online = useOnline();
  const waiting = useUnsynced().length;
  const slow = useSlow(online && waiting > 0);

  if (!online) {
    // A lasting state: a bar at the top that the page makes room for (see #sync-bar in the app layout).
    return (
      <div
        id="sync-bar"
        role="status"
        className="fixed inset-x-0 top-0 z-50 truncate border-b border-line bg-surface-solid/95 px-4 pt-[max(0.375rem,env(safe-area-inset-top))] pb-1.5 text-center text-[13px] text-muted sm:backdrop-blur-md"
      >
        <span className="text-text">{waiting > 0 ? `Offline · ${waiting} saved on this phone, syncs later` : "Offline · changes sync when you’re back"}</span>
      </div>
    );
  }
  // Online, a save in flight: normally done in a moment, so nothing shows (a bar
  // here made the page jump on every weight edit). Only a slow one gets a small
  // floating label, which never moves the page.
  if (!slow || waiting === 0) return null;
  return (
    <div
      role="status"
      className="pointer-events-none fixed top-[calc(env(safe-area-inset-top)+0.5rem)] right-3 z-50 animate-fade rounded-full border border-line bg-surface-solid/95 px-3 py-1 text-[12px] text-accent"
    >
      Syncing {waiting}…
    </div>
  );
}

/** True once `active` has stayed true for 4 s. */
function useSlow(active: boolean) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!active) return;
    const t = setTimeout(() => setSlow(true), 4000);
    return () => {
      clearTimeout(t);
      setSlow(false);
    };
  }, [active]);
  return active && slow;
}
