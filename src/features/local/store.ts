"use client";

import { useSyncExternalStore } from "react";
import { deleteBodyWeight, saveBodyWeight } from "@/features/body/actions";
import { addItems, removeFromDay, reorderDay, restoreToDay, setDayTitle } from "@/features/routine/actions";
import { finishWorkout, saveExerciseSets } from "@/features/workout/actions";
import { isNetworkError, isRedirect } from "@/lib/network";
import { apply, keyOf, type Op } from "./ops";
import { BASE_PREFIX, clearLocalData } from "./clear";
import type { LoggedSet, Replica } from "./types";

/**
 * The app's data on the phone — what makes it work offline.
 *
 * - `base`: the user's data as the server last sent it (/api/replica), kept in
 *   localStorage so the app opens with no signal.
 * - `outbox`: changes not yet on the server, also kept in localStorage, sent
 *   one at a time in order and retried until they land.
 * - Screens read `base` with the outbox applied (useLocal), so a change shows
 *   everywhere straight away, online or not.
 *
 * The base is fetched again on start, focus, reconnect and page changes, so
 * changes from other devices come in too. With several tabs open, storage is
 * the shared copy and one tab sends (Web Locks). Two devices changing the same
 * thing: the last change sent wins (one person, one phone — kept simple).
 */

/**
 * `landedAt` set = sent and accepted (when). Kept applied until a fetch that
 * started after it replaces the base, so a change never flickers away between
 * landing and the next fetch, even across restarts.
 */
type Entry = { id: string; userId: string; key: string | null; op: Op; landedAt?: number };
export type Rejected = { op: Op; error: string };
export type LocalStatus = { ready: boolean; fetching: boolean; error: "offline" | "failed" | "signed-out" | null };

const BASE_KEY = (userId: string) => `repslift:replica:v1:${userId}`;
const OUTBOX_KEY = "repslift:outbox:v1";
/** The set queue from before this store (one entry per date|exercise): moved into the outbox. */
const LEGACY_SETS_KEY = "repslift:unsynced:v1";
/** Only one tab sends (Web Locks); the others see its progress through storage. */
const SEND_LOCK = "repslift:send";
/** A change the server refused: tried again (it may be a blip) this many times, then dropped. */
const SERVER_RETRIES = 3;
const REFRESH_EVERY = 10_000;

let userId: string | null = null;
let base: Replica | null = null;
/** In memory, mirrored to localStorage, which is the shared copy: re-read before every change (other tabs). */
let outbox: Entry[] = [];
let loaded = false;
let status: LocalStatus = { ready: false, fetching: false, error: null };

// What the hooks return, rebuilt in publish().
let view: Replica | null = null;
let pending: Entry[] = [];

let inFlight: string | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryDelay = 2000;
let refreshSoon: ReturnType<typeof setTimeout> | null = null;
let lastFetch = 0;
let fetching: Promise<void> | null = null;
/** A forced fetch asked for while another runs: runs after it (that one may predate the change). */
let refetch: Promise<void> | null = null;
/** This tab's send loop is running (or waiting for the lock / to retry): never two at once. */
let running = false;
const failures = new Map<string, number>();

const listeners = new Set<() => void>();
const rejectListeners = new Set<(r: Rejected) => void>();

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

/* ---------------------------------------------------------------- storage */

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Latest outbox from storage (another tab may have changed it). */
function reloadOutbox() {
  const stored = read<Entry[]>(OUTBOX_KEY);
  if (stored) outbox = stored;
}

/**
 * Unsent changes are what matter most: if storage is full, the saved copy of
 * the data (re-fetched any time there's signal) makes room for them.
 */
function saveOutbox() {
  if (write(OUTBOX_KEY, outbox)) return;
  try {
    clearLocalData();
  } catch {}
  write(OUTBOX_KEY, outbox);
}

function saveBase(forUser: string, replica: Replica) {
  write(BASE_KEY(forUser), replica);
}

/** Change the outbox: on the latest stored copy, then save and show. */
function mutate(change: (entries: Entry[]) => Entry[]) {
  reloadOutbox();
  outbox = change(outbox);
  saveOutbox();
  publish();
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  reloadOutbox();
  // Sets queued by the previous version of the app: keep them.
  type LegacySets = { userId: string; date: string; exerciseId: string; sets: LoggedSet[]; refresh: boolean };
  const legacy = Object.values(read<Record<string, LegacySets>>(LEGACY_SETS_KEY) ?? {}).map((e): Entry => {
    const op: Op = { t: "sets", date: e.date, exerciseId: e.exerciseId, sets: e.sets, refresh: e.refresh };
    return { id: newId(), userId: e.userId, key: keyOf(op), op };
  });
  if (legacy.length) {
    outbox = [...outbox, ...legacy];
    saveOutbox();
  }
  try {
    localStorage.removeItem(LEGACY_SETS_KEY);
  } catch {}

  // Another tab changed the outbox or fetched the data: show it.
  window.addEventListener("storage", (e) => {
    if (e.key === OUTBOX_KEY) {
      reloadOutbox();
      publish();
    } else if (userId && e.key === BASE_KEY(userId)) {
      const next = read<Replica>(BASE_KEY(userId));
      if (next?.userId === userId) {
        base = next;
        publish();
      }
    }
  });
  window.addEventListener("online", () => {
    flush();
    void refresh();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    flush();
    void refresh();
  });
}

/* ---------------------------------------------------------------- publish */

function publish() {
  const mine = outbox.filter((e) => e.userId === userId);
  view = base && base.userId === userId ? mine.reduce((r, e) => apply(r, e.op), base) : null;
  pending = mine.filter((e) => e.landedAt === undefined);
  status = { ...status, ready: view !== null };
  listeners.forEach((l) => l());
}

function setStatus(patch: Partial<LocalStatus>) {
  status = { ...status, ...patch };
  listeners.forEach((l) => l());
}

/* -------------------------------------------------------------- lifecycle */

/** Signed in as `forUser` (called on every app page): load their data, send what's queued, fetch fresh. */
export function startLocal(forUser: string) {
  load();
  if (userId === forUser) {
    flush();
    void refresh();
    return;
  }
  userId = forUser;
  base = read<Replica>(BASE_KEY(forUser));
  // Data of anyone else who used this phone goes — their unsent changes too
  // (they were warned when signing out with changes still unsent).
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(BASE_PREFIX) && k !== BASE_KEY(forUser)) localStorage.removeItem(k);
    }
  } catch {
    // Storage blocked: nothing kept on the phone to clear.
  }
  mutate((entries) => entries.filter((e) => e.userId === forUser));
  status = { ready: false, fetching: false, error: null };
  publish();
  flush();
  void refresh(true);
}

/** Signed out: forget the data on the phone (unsent changes too — the sign-out button warns first). */
export function clearLocal() {
  clearLocalData();
  mutate((entries) => entries.filter((e) => e.userId !== userId));
  base = null;
  userId = null;
  publish();
}

/** How many changes of the signed-in user aren't on the server yet. */
export function pendingCount() {
  load();
  reloadOutbox();
  return outbox.filter((e) => e.userId === userId && e.landedAt === undefined).length;
}

/* ---------------------------------------------------------------- changes */

/** Make a change: shows everywhere at once, and is sent when there's signal. */
export function dispatch(op: Op) {
  if (!userId) return;
  const forUser = userId;
  const key = keyOf(op);
  // A newer change replaces an unsent one with the same key (latest sets, latest title…),
  // and goes to the back so it's sent after anything it may depend on. One being sent,
  // or already sent, stays: the new one follows it.
  const replaced = (e: Entry) => key !== null && e.key === key && e.userId === forUser && e.landedAt === undefined && e.id !== inFlight;
  mutate((entries) => [...entries.filter((e) => !replaced(e)), { id: newId(), userId: forUser, key, op }]);
  flush();
}

function flush() {
  if (running || !userId) return;
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  running = true;
  // One tab sends at a time (another tab's loop would send the same changes).
  const locked = typeof navigator !== "undefined" && navigator.locks ? navigator.locks.request(SEND_LOCK, run) : run();
  void locked
    .catch(() => {})
    .finally(() => {
      running = false;
    });
}

async function run() {
  for (;;) {
    reloadOutbox();
    const entry = outbox.find((e) => e.userId === userId && e.landedAt === undefined);
    if (!entry) return;
    inFlight = entry.id;
    const result = await send(entry.op).then(
      (r) => r,
      (e: unknown) => (isRedirect(e) ? ("signed-out" as const) : isNetworkError(e) ? ("offline" as const) : ("error" as const)),
    );
    inFlight = null;
    // Session expired (Next is going to /login): keep it for the next sign-in.
    if (result === "signed-out") return;
    // No signal, or the server failing (5xx, or this tab runs an older version of
    // the app until it reloads): keep it and try again later — never lose it.
    if (result === "offline" || result === "error") {
      retryTimer = setTimeout(flush, retryDelay);
      retryDelay = Math.min(retryDelay * 2, 60_000);
      return;
    }
    retryDelay = 2000;
    if (result.ok) {
      failures.delete(entry.id);
      const at = Date.now();
      mutate((entries) => entries.map((e) => (e.id === entry.id ? { ...e, landedAt: at } : e)));
      continue;
    }
    // Refused (the server checked it and said no). Maybe a blip: try a few more
    // times, then drop it, say so, and load the server's version.
    const n = (failures.get(entry.id) ?? 0) + 1;
    failures.set(entry.id, n);
    if (n <= SERVER_RETRIES) {
      await new Promise((r) => setTimeout(r, 2000 * 4 ** (n - 1)));
      continue;
    }
    failures.delete(entry.id);
    mutate((entries) => entries.filter((e) => e.id !== entry.id));
    rejectListeners.forEach((l) => l({ op: entry.op, error: result.error }));
    if (refreshSoon) clearTimeout(refreshSoon);
    refreshSoon = setTimeout(() => void refresh(true), 300);
  }
}

type Result = { ok: true } | { ok: false; error: string };
const normal = (r: { ok: boolean; error?: string; message?: string; fieldErrors?: Record<string, string[] | undefined> }): Result =>
  r.ok ? { ok: true } : { ok: false, error: r.error ?? r.message ?? Object.values(r.fieldErrors ?? {})[0]?.[0] ?? "Couldn't save. Try again." };

async function send(op: Op): Promise<Result> {
  switch (op.t) {
    case "sets":
      return normal(await saveExerciseSets({ date: op.date, exerciseId: op.exerciseId, sets: op.sets, refresh: op.refresh }));
    case "finish":
      return normal(await finishWorkout({ date: op.date, title: op.title, at: op.at }));
    case "bodyWeight":
      return normal(await saveBodyWeight({ date: op.date, weightKg: op.weightKg }));
    case "bodyWeightDelete":
      return normal(await deleteBodyWeight(op.date));
    case "dayTitle":
      return normal(await setDayTitle({ weekday: op.weekday, title: op.title }));
    case "addItems":
      return normal(await addItems({ weekday: op.weekday, items: op.items }));
    case "removeItem":
      return normal(await removeFromDay(op.itemId));
    case "restoreItem":
      return normal(await restoreToDay({ weekday: op.weekday, exerciseId: op.exerciseId, index: op.index, itemId: op.itemId }));
    case "reorder":
      return normal(await reorderDay({ weekday: op.weekday, ids: op.itemIds }));
  }
}

/** Called when the server refuses a change (it's dropped, and the server's version is loaded). */
export function onRejected(listener: (r: Rejected) => void) {
  rejectListeners.add(listener);
  return () => void rejectListeners.delete(listener);
}

/* ----------------------------------------------------------------- fetch */

/**
 * Fetch the user's data from the server (start, focus, reconnect, page change;
 * not after every change — the screens already show it). Skipped when fetched
 * in the last few seconds (unless `force`) or while offline. Changes that land
 * while a fetch runs stay applied on top of its reply until a later fetch
 * covers them. A forced fetch asked for while another runs waits and fetches
 * again, since the running one may have started before the caller's change.
 */
export function refresh(force = false): Promise<void> {
  if (!userId || typeof navigator === "undefined") return Promise.resolve();
  if (fetching) {
    if (!force) return fetching;
    return (refetch ??= fetching.then(() => {
      refetch = null;
      return refresh(true);
    }));
  }
  if (!force && Date.now() - lastFetch < REFRESH_EVERY) return Promise.resolve();
  if (!navigator.onLine) {
    setStatus({ error: base ? null : "offline" });
    return Promise.resolve();
  }
  const forUser = userId;
  // Changes that landed before this point are in the reply.
  const startedAt = Date.now();
  lastFetch = startedAt;
  fetching = (async () => {
    setStatus({ fetching: true });
    let res: Response;
    try {
      res = await fetch("/api/replica", { cache: "no-store", credentials: "same-origin" });
    } catch {
      return setStatus({ fetching: false, error: base ? null : "offline" });
    }
    // Signed out (401, or the proxy redirected to /login): with nothing to show, ask to sign in.
    if (res.status === 401 || res.redirected) {
      return setStatus({ fetching: false, error: base ? null : "signed-out" });
    }
    if (!res.ok) return setStatus({ fetching: false, error: base ? null : "failed" });
    let next: Replica;
    try {
      next = (await res.json()) as Replica;
    } catch {
      return setStatus({ fetching: false, error: base ? null : "failed" });
    }
    if (userId !== forUser || next.userId !== forUser) return setStatus({ fetching: false });
    base = next;
    saveBase(forUser, next);
    status = { ...status, fetching: false, error: null };
    mutate((entries) => entries.filter((e) => e.landedAt === undefined || e.landedAt >= startedAt));
  })().finally(() => {
    fetching = null;
  });
  return fetching;
}

/* ----------------------------------------------------------------- hooks */

function subscribe(cb: () => void) {
  load();
  listeners.add(cb);
  return () => void listeners.delete(cb);
}

/** The user's data with every unsent change applied; null until loaded (server render, first visit). */
export function useLocal(): Replica | null {
  return useSyncExternalStore(
    subscribe,
    () => view,
    () => null,
  );
}

const SERVER_STATUS: LocalStatus = { ready: false, fetching: false, error: null };
export function useLocalStatus(): LocalStatus {
  return useSyncExternalStore(
    subscribe,
    () => status,
    () => SERVER_STATUS,
  );
}

const NONE: Entry[] = [];
/** Changes not yet on the server, for the signed-in user. */
export function usePending(): readonly { op: Op }[] {
  return useSyncExternalStore(
    subscribe,
    () => pending,
    () => NONE,
  );
}
