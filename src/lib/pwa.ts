"use client";

import { useSyncExternalStore } from "react";
import { clearLocalData } from "@/features/local/clear";

/* ---------------------------------------------------------------------------
 * Small store helper: a value plus listeners, read with useSyncExternalStore.
 * ------------------------------------------------------------------------- */
function store<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: T) {
      value = next;
      listeners.forEach((l) => l());
    },
    subscribe(l: () => void) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

/* ---------------------------------------------------------------------------
 * Install
 * ------------------------------------------------------------------------- */
type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const installPrompt = store<InstallPromptEvent | null>(null);

// Chrome/Android fire this once, early, when the app can be installed. Caught at
// load (this module is part of the app shell) and kept for the Install button.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // our own button instead of the mini-infobar
    installPrompt.set(e as InstallPromptEvent);
  });
  window.addEventListener("appinstalled", () => installPrompt.set(null));
}

/** Running as the installed app (home screen), not in a browser tab. */
export function isStandalone() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** iPhone/iPad Safari: no install prompt, only Share → Add to Home Screen. */
export function isIos() {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export type InstallState = "installed" | "prompt" | "ios" | "unsupported";

/** How (or whether) this device can install the app right now. */
export function useInstallState(): InstallState {
  const prompt = useSyncExternalStore(installPrompt.subscribe, installPrompt.get, () => null);
  const standalone = useSyncExternalStore(noop, isStandalone, () => false);
  const ios = useSyncExternalStore(noop, isIos, () => false);
  if (standalone) return "installed";
  if (prompt) return "prompt";
  if (ios) return "ios";
  return "unsupported";
}

/** Shows the browser's install dialog (Chrome/Android). */
export async function promptInstall() {
  const e = installPrompt.get();
  if (!e) return false;
  await e.prompt();
  const { outcome } = await e.userChoice;
  installPrompt.set(null); // a prompt can only be used once
  return outcome === "accepted";
}

/* ---------------------------------------------------------------------------
 * Service worker + update prompt
 * ------------------------------------------------------------------------- */
const waitingWorker = store<ServiceWorker | null>(null);
let watchingUpdates = false;

export const useUpdateReady = () =>
  useSyncExternalStore(
    waitingWorker.subscribe,
    () => waitingWorker.get() !== null,
    () => false,
  );

/** Registers /sw.js (production only) and watches for a newer deploy. */
export async function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return null;
  const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });

  const track = (worker: ServiceWorker | null) => {
    if (!worker) return;
    const check = () => {
      // Installed while an older version controls the page: a real update.
      if (worker.state === "installed" && navigator.serviceWorker.controller) waitingWorker.set(worker);
      // Thrown away (a newer one replaced it): nothing to offer.
      if (worker.state === "redundant" && waitingWorker.get() === worker) waitingWorker.set(null);
    };
    check();
    worker.addEventListener("statechange", check);
  };
  track(reg.waiting);
  track(reg.installing); // an update may already be installing (its updatefound came before this)
  reg.addEventListener("updatefound", () => track(reg.installing));

  // Look for a new deploy whenever the app comes back into view (one listener per page).
  if (!watchingUpdates) {
    watchingUpdates = true;
    // A new version took over (Reload tapped here or in another window): every
    // window reloads, so none keeps running old code.
    if (navigator.serviceWorker.controller) {
      let reloaded = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (reloaded) return;
        reloaded = true;
        location.reload();
      });
    }
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") reg.update().catch(() => {});
    });
  }
  return reg;
}

/** Switch to the new version and reload once it has taken over. */
export function applyUpdate() {
  const worker = waitingWorker.get();
  // Already taken over (e.g. "Reload" tapped in another window): just reload.
  if (!worker || worker.state !== "installed") return location.reload();
  worker.postMessage({ type: "SKIP_WAITING" }); // the controllerchange listener reloads
}

/** Ask the worker to fetch the main pages so they open offline. */
export async function warmPages(urls: string[]) {
  if (!("serviceWorker" in navigator)) return;
  const reg = await navigator.serviceWorker.ready;
  reg.active?.postMessage({ type: "WARM", urls });
}

/** Deletes cached pages and the data copy on the phone (they hold the signed-in user's data). */
export async function clearAppCaches() {
  clearLocalData();
  if (typeof caches === "undefined") return;
  for (const name of await caches.keys()) if (name.startsWith("repslift-pages") || name === "repslift-photos") await caches.delete(name);
}

/* ---------------------------------------------------------------------------
 * Notifications
 * ------------------------------------------------------------------------- */
export type NotifyState = NotificationPermission | "unsupported";

/** Only bumped to re-render; the live permission is always read fresh. */
const permissionTick = store(0);

function readPermission(): NotifyState {
  // iPhone suspends the app's background worker, so a timed alert can't fire there
  // (that needs a push server): not offered.
  if (typeof window === "undefined" || isIos() || !("Notification" in window) || !("serviceWorker" in navigator)) return "unsupported";
  return Notification.permission;
}

export function useNotifyState(): NotifyState {
  return useSyncExternalStore(permissionTick.subscribe, readPermission, () => "unsupported");
}

export async function requestNotifications() {
  if (readPermission() === "unsupported") return "unsupported";
  const result = await Notification.requestPermission();
  permissionTick.set(permissionTick.get() + 1);
  return result;
}

/**
 * Rest-timer alert, kept by the service worker: the page's own timers pause
 * while the phone is locked. `at` = when rest ends; null cancels it. The worker
 * skips the alert if the app is on screen at that moment.
 */
export async function scheduleRestAlert(at: number | null) {
  if (readPermission() !== "granted") return;
  const reg = await navigator.serviceWorker.getRegistration();
  reg?.active?.postMessage(at === null ? { type: "REST_CANCEL" } : { type: "REST", at });
}

function noop() {
  return () => {};
}
