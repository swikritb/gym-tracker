"use client";

import { useOnline } from "@/lib/use-online";
import { useUnsynced } from "./sync";

/** A slim bar at the top: offline, and/or sets waiting to be sent. */
export function SyncStatus() {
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
      className="fixed inset-x-0 top-0 z-50 border-b border-line bg-surface-solid/95 px-4 pt-[max(0.375rem,env(safe-area-inset-top))] pb-1.5 text-center text-[13px] text-muted backdrop-blur-md"
    >
      <span className={online ? "text-accent" : "text-text"}>{text}</span>
    </div>
  );
}
