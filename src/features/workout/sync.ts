"use client";

import { useSyncExternalStore } from "react";
import { isNetworkError, isRedirect } from "@/lib/network";
import { saveExerciseSets } from "./actions";

/**
 * Offline-safe saving of workout sets.
 *
 * Every change is written to localStorage first, then sent. If the phone has
 * no signal (common in gyms), it stays there and is retried — on reconnect,
 * when the app comes back into view, and on a backoff timer — so a tick is
 * never lost. One request per exercise is in flight at a time and always
 * carries the latest sets, so an older save can't land after a newer one.
 */

export type SetPayload = { weightKg: number; reps: number | null; done: boolean };
export type Unsynced = { userId: string; date: string; exerciseId: string; sets: SetPayload[]; refresh: boolean; v: number };
export type Rejected = { date: string; exerciseId: string; error: string };

const KEY = "repslift:unsynced:v1";
const SERVER_RETRIES = 2;

let userId: string | null = null;
let entries: Record<string, Unsynced> = {};
let snapshot: Unsynced[] = [];
let loaded = false;
let version = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryDelay = 2000;
const inFlight = new Set<string>();
const serverFailures = new Map<string, number>();
const listeners = new Set<() => void>();
const rejectListeners = new Set<(r: Rejected) => void>();

const keyOf = (date: string, exerciseId: string) => `${date}|${exerciseId}`;

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    entries = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, Unsynced>;
    version = Math.max(0, ...Object.values(entries).map((e) => e.v));
  } catch {
    entries = {};
  }
  window.addEventListener("online", flushAll);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") flushAll();
  });
  publish();
}

function publish() {
  snapshot = Object.values(entries).filter((e) => e.userId === userId);
  try {
    localStorage.setItem(KEY, JSON.stringify(entries));
  } catch {
    // storage full or blocked: still saves while online
  }
  listeners.forEach((l) => l());
}

function remove(key: string) {
  const rest = { ...entries };
  delete rest[key];
  entries = rest;
}

/**
 * Start syncing for the signed-in user; sends anything left over from before.
 * Called from the app layout on every page, so leftovers are sent even if
 * Home is never opened.
 */
export function startSync(forUser: string) {
  load();
  if (userId !== forUser) {
    userId = forUser;
    publish();
  }
  flushAll();
}

/** Signed out: keep everything on the phone, but stop sending it. */
export function stopSync() {
  if (userId === null) return;
  userId = null;
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  publish();
}

/** Queue the latest sets of one exercise on one day and send them. */
export function queueSave(date: string, exerciseId: string, sets: SetPayload[], refresh: boolean) {
  if (!userId) return;
  const key = keyOf(date, exerciseId);
  entries = { ...entries, [key]: { userId, date, exerciseId, sets, refresh: refresh || !!entries[key]?.refresh, v: ++version } };
  publish();
  void send(key);
}

function flushAll() {
  if (!userId) return;
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  for (const e of snapshot) void send(keyOf(e.date, e.exerciseId));
}

function scheduleRetry(delay = retryDelay) {
  if (retryTimer) return;
  retryTimer = setTimeout(flushAll, delay);
  retryDelay = Math.min(retryDelay * 2, 30_000);
}

async function send(key: string) {
  const entry = entries[key];
  if (!entry || entry.userId !== userId || inFlight.has(key)) return;
  inFlight.add(key);
  let res: Awaited<ReturnType<typeof saveExerciseSets>>;
  try {
    res = await saveExerciseSets({ date: entry.date, exerciseId: entry.exerciseId, sets: entry.sets, refresh: entry.refresh });
  } catch (e) {
    inFlight.delete(key);
    // Session expired: Next is redirecting to /login. Keep the entry on the
    // phone; it's sent after signing back in.
    if (isRedirect(e)) return;
    // Lost connection: keep it and try again later.
    if (isNetworkError(e)) scheduleRetry();
    else reject(key, entry, "Couldn't save. Try again.");
    return;
  }
  inFlight.delete(key);
  retryDelay = 2000;

  if (!res.ok) {
    // Retry a couple of times in case it was a blip, then give up and tell the user.
    const failures = (serverFailures.get(key) ?? 0) + 1;
    if (failures <= SERVER_RETRIES) {
      serverFailures.set(key, failures);
      setTimeout(() => void send(key), 1500 * failures);
      return;
    }
    reject(key, entry, res.error);
    return;
  }
  serverFailures.delete(key);
  const latest = entries[key];
  if (latest?.v === entry.v) {
    remove(key);
    publish();
  } else if (latest) {
    void send(key); // changed while this save was running
  }
}

function reject(key: string, entry: Unsynced, error: string) {
  serverFailures.delete(key);
  // Newer changes were made meanwhile: they may well be fine, so send them
  // instead of dropping them along with the refused one.
  if (entries[key] && entries[key].v !== entry.v) {
    void send(key);
    return;
  }
  remove(key);
  publish();
  rejectListeners.forEach((l) => l({ date: entry.date, exerciseId: entry.exerciseId, error }));
}

/** Called when the server refuses a save, so the screen can reload what's stored. */
export function onRejected(listener: (r: Rejected) => void) {
  rejectListeners.add(listener);
  return () => void rejectListeners.delete(listener);
}

function subscribe(cb: () => void) {
  load();
  listeners.add(cb);
  return () => void listeners.delete(cb);
}

export const EMPTY: Unsynced[] = [];

/** Changes not yet saved to the server for the signed-in user. */
export function useUnsynced(): Unsynced[] {
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => EMPTY,
  );
}
