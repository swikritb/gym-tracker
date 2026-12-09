"use client";

import { useEffect } from "react";
import { useOnline } from "@/lib/use-online";
import { startSync, stopSync, useUnsynced } from "./sync";

/**
 * Starts the set-sync queue for the signed-in user on every app page, and
 * shows a slim bar at the top when offline and/or sets are waiting to be sent.
 */
export function SyncStatus({ userId }: { userId: string }) {
  useEffect(() => {
    startSync(userId);
    return stopSync; // leaving the app pages (sign-out)
  }, [userId]);
  const online = useOnline();
  const waiting = useUnsynced().length;
  if (online && waiting === 0) return null;
  const text = !online
    ? waiting > 0
      ? `Offline — ${waiting} ${waiting === 1 ? "exercise" : "exercises"} saved on this phone, will sync when you’re back online`
      : "Offline — changes you make to your workout will sync when you’re back online"
    : `Syncing ${waiting} ${waiting === 1 ? "exercise" : "exercises"}…`;
  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-50 border-b border-line bg-surface-solid/95 px-4 pt-[max(0.375rem,env(safe-area-inset-top))] pb-1.5 text-center text-[13px] text-muted sm:backdrop-blur-md"
    >
      <span className={online ? "text-accent" : "text-text"}>{text}</span>
    </div>
  );
}
