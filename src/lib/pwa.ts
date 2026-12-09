"use client";

import { useSyncExternalStore } from "react";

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
    };
    check();
    worker.addEventListener("statechange", check);
  };
  track(reg.waiting);
  reg.addEventListener("updatefound", () => track(reg.installing));

  // Look for a new deploy whenever the app comes back into view.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") reg.update().catch(() => {});
  });
  return reg;
}

/** Switch to the new version and reload once it has taken over. */
export function applyUpdate() {
  const worker = waitingWorker.get();
  if (!worker) return location.reload();
  let reloaded = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloaded) return;
    reloaded = true;
    location.reload();
  });
  worker.postMessage({ type: "SKIP_WAITING" });
}

/** Ask the worker to fetch the main pages so they open offline. */
export async function warmPages(urls: string[]) {
  if (!("serviceWorker" in navigator)) return;
  const reg = await navigator.serviceWorker.ready;
  reg.active?.postMessage({ type: "WARM", urls });
}

/** Deletes cached pages (they hold the signed-in user's data). */
export async function clearAppCaches() {
  if (typeof caches === "undefined") return;
  await caches.delete("repslift-pages");
}

/* ---------------------------------------------------------------------------
 * Notifications
 * ------------------------------------------------------------------------- */
export type NotifyState = NotificationPermission | "unsupported" | "needs-install";

const permission = store<NotifyState>("unsupported");

function readPermission(): NotifyState {
  if (typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator)) {
    // iPhone only allows notifications in the installed app.
    return isIos() && !isStandalone() ? "needs-install" : "unsupported";
  }
  return Notification.permission;
}

export function useNotifyState(): NotifyState {
  return useSyncExternalStore(
    permission.subscribe,
    () => (permission.get() === "unsupported" ? readPermission() : permission.get()),
    () => "unsupported",
  );
}

export async function requestNotifications() {
  if (!("Notification" in window)) return readPermission();
  const result = await Notification.requestPermission();
  permission.set(result);
  return result;
}

/** A system notification, only when the app isn't on screen (otherwise the in-app toast is enough). */
export async function notifyIfHidden(title: string, body: string) {
  if (typeof document === "undefined" || document.visibilityState === "visible") return;
  if (!("Notification" in window) || Notification.permission !== "granted" || !("serviceWorker" in navigator)) return;
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification(title, {
    body,
    tag: "rest", // replaces the previous one instead of stacking
    icon: "/icons/192",
    badge: "/icons/192",
    data: { url: "/" },
  });
}

function noop() {
  return () => {};
}
