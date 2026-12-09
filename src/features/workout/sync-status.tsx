"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Toast, useToast } from "@/components/ui/toast";
import { onRejected, refresh, startLocal, usePending } from "@/features/local/store";
import { useOnline } from "@/lib/use-online";

/**
 * Starts the phone's data store for the signed-in user on every app page
 * (loads their data, sends queued changes, fetches fresh data on each page
 * change), and shows a slim bar at the top when offline (a small label if
 * sending is slow).
 */
export function SyncStatus({ userId }: { userId: string }) {
  useEffect(() => {
    startLocal(userId);
  }, [userId]);
  // Changes from other devices come in as you move around the app.
  const pathname = usePathname();
  useEffect(() => {
    void refresh();
  }, [pathname]);

  // A change the server refused (not a lost connection): it's dropped and the server's version shown.
  const { toast, show, dismiss } = useToast(5000);
  useEffect(() => onRejected(({ error }) => show({ title: "Not saved", text: error, tone: "error" })), [show]);

  const online = useOnline();
  const waiting = usePending().length;
  const slow = useSlow(online && waiting > 0);
  return (
    <>
      <Bar online={online} waiting={waiting} slow={slow} />
      <Toast toast={toast} onDismiss={dismiss} />
    </>
  );
}

function Bar({ online, waiting, slow }: { online: boolean; waiting: number; slow: boolean }) {
  if (!online) {
    // A lasting state: a bar at the top that the page makes room for (see #sync-bar in the app layout).
    return (
      <div
        id="sync-bar"
        role="status"
        className="fixed inset-x-0 top-0 z-50 truncate border-b border-line bg-surface-solid/95 px-4 pt-[max(0.375rem,env(safe-area-inset-top))] pb-1.5 text-center text-[13px] text-muted sm:backdrop-blur-md"
      >
        <span className="text-text">
          {waiting > 0 ? `Offline · ${waiting} ${waiting === 1 ? "change" : "changes"} saved on this phone` : "Offline · changes sync when you’re back"}
        </span>
      </div>
    );
  }
  // Online, sending: normally done in a moment, so nothing shows (a bar here made
  // the page jump on every edit). Only a slow send gets a small floating label.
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
