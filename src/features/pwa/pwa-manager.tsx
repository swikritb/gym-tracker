"use client";

import { useEffect } from "react";
import { applyUpdate, clearAppCaches, registerServiceWorker, useUpdateReady, warmPages } from "@/lib/pwa";

const LAST_USER = "repslift:last-user";
/** The tabs, so each opens offline even before it's been visited. */
const PAGES = ["/", "/routine", "/progress", "/body", "/streak", "/day", "/profile"];

/**
 * App-shell PWA wiring, on every signed-in page: registers the service worker,
 * pre-loads the main pages for offline use (once per app session), drops cached
 * pages that belong to a different account, and offers new versions.
 */
export function PwaManager({ userId }: { userId: string }) {
  useEffect(() => {
    // Another account was signed in on this phone: its cached pages must go.
    if (localStorage.getItem(LAST_USER) !== userId) {
      void clearAppCaches();
      localStorage.setItem(LAST_USER, userId);
      sessionStorage.removeItem("repslift:warmed");
    }
    registerServiceWorker()
      .then((reg) => {
        if (!reg || sessionStorage.getItem("repslift:warmed")) return;
        sessionStorage.setItem("repslift:warmed", "1");
        return warmPages(PAGES);
      })
      .catch(() => {});
  }, [userId]);

  const updateReady = useUpdateReady();
  if (!updateReady) return null;
  return (
    <div className="pointer-events-none fixed inset-x-4 top-[calc(env(safe-area-inset-top)+0.75rem)] z-50 flex justify-center">
      <div
        role="status"
        className="pointer-events-auto flex w-full max-w-sm animate-toast items-center gap-3 rounded border border-accent bg-surface-solid/95 py-2 pr-2 pl-4 shadow-[0_20px_60px_-20px_var(--color-accent)]"
      >
        <span className="min-w-0 flex-1 text-sm">
          <span className="font-semibold">New version ready</span>
          <span className="block text-[13px] text-muted">Your sets are safe — reloading keeps them.</span>
        </span>
        <button
          type="button"
          onClick={applyUpdate}
          className="min-h-11 shrink-0 rounded-[3px] bg-accent px-4 text-sm font-semibold text-on-accent transition-transform active:scale-95"
        >
          Reload
        </button>
      </div>
    </div>
  );
}
