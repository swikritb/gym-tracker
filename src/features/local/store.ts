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
 * After the outbox empties (and on start, focus, reconnect and page changes)
 * the base is fetched again, so changes from other devices come in too.
 */

/**
 * `seq` set = sent and accepted (number = how many had landed by then). Kept
 * applied until a fetch that started after it replaces the base, so a change
 * never flickers away between landing and the next fetch, even across restarts.
 */
type Entry = { id: number; userId: string; key: string | null; op: Op; seq?: number };
export type Rejected = { op: Op; error: string };
export type LocalStatus = { ready: boolean; fetching: boolean; error: "offline" | "failed" | null };

const BASE_KEY = (userId: string) => `repslift:replica:v1:${userId}`;
const OUTBOX_KEY = "repslift:outbox:v1";
/** The set queue from before this store (one entry per date|exercise): moved into the outbox. */
const LEGACY_SETS_KEY = "repslift:unsynced:v1";
const SERVER_RETRIES = 2;
const REFRESH_EVERY = 10_000;

let userId: string | null = null;
let base: Replica | null = null;
let outbox: Entry[] = [];
let nextId = 1;
let loaded = false;
let status: LocalStatus = { ready: false, fetching: false, error: null };

// What the hooks return, rebuilt in publish().
let view: Replica | null = null;
let pending: Entry[] = [];

let inFlight: Entry | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryDelay = 2000;
let refreshAfterFlush: ReturnType<typeof setTimeout> | null = null;
/** How many changes have landed on the server (stamps Entry.seq). */
let landed = 0;
let lastFetch = 0;
let fetching: Promise<void> | null = null;
/** A forced fetch asked for while another runs: runs after it (that one may predate the change). */
let refetch: Promise<void> | null = null;
/** The send loop is running (also while it waits to retry): never two at once. */
let running = false;
const failures = new Map<number, number>();

const listeners = new Set<() => void>();
const rejectListeners = new Set<(r: Rejected) => void>();

/* ---------------------------------------------------------------- storage */

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: keeps working in memory while the app is open.
  }
}

const saveOutbox = () => write(OUTBOX_KEY, outbox);

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  const stored = read<Entry[]>(OUTBOX_KEY) ?? [];
  // Sets queued by the previous version of the app: keep them.
  type LegacySets = { userId: string; date: string; exerciseId: string; sets: LoggedSet[]; refresh: boolean };
  const legacy = Object.values(read<Record<string, LegacySets>>(LEGACY_SETS_KEY) ?? {}).map((e): Entry => {
    const op: Op = { t: "sets", date: e.date, exerciseId: e.exerciseId, sets: e.sets, refresh: e.refresh };
    return { id: 0, userId: e.userId, key: keyOf(op), op };
  });
  // Landed before a restart: the seq counter starts again, so they're refreshed away by the first fetch.
  outbox = [...stored, ...legacy].map((e, i) => ({ ...e, id: i + 1, seq: e.seq === undefined ? undefined : 0 }));
  nextId = outbox.length + 1;
  saveOutbox();
  try {
    localStorage.removeItem(LEGACY_SETS_KEY);
  } catch {}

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
  pending = mine.filter((e) => e.seq === undefined);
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
  // Data of anyone else who used this phone goes.
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(BASE_PREFIX) && k !== BASE_KEY(forUser)) localStorage.removeItem(k);
    }
  } catch {
    // Storage blocked: nothing kept on the phone to clear.
  }
  status = { ready: false, fetching: false, error: null };
  publish();
  flush();
  void refresh(true);
}

/** Signed out: forget the data on the phone. Unsent changes stay and are sent at the next sign-in. */
export function clearLocal() {
  clearLocalData();
  base = null;
  userId = null;
  publish();
}

/* ---------------------------------------------------------------- changes */

/** Make a change: shows everywhere at once, and is sent when there's signal. */
export function dispatch(op: Op) {
  if (!userId) return;
  const key = keyOf(op);
  // A newer change replaces an unsent one with the same key (latest sets, latest title…),
  // and goes to the back so it's sent after anything it may depend on. One being sent,
  // or already sent, stays: the new one follows it.
  const replaced = (e: Entry) => key !== null && e.key === key && e.userId === userId && e.seq === undefined && e !== inFlight;
  outbox = [...outbox.filter((e) => !replaced(e)), { id: nextId++, userId, key, op }];
  saveOutbox();
  publish();
  flush();
}

function flush() {
  if (running || !userId) return;
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  running = true;
  void run().finally(() => {
    running = false;
  });
}

async function run() {
  let sentAny = false;
  for (;;) {
    const entry = outbox.find((e) => e.userId === userId && e.seq === undefined);
    if (!entry) break;
    inFlight = entry;
    const result = await send(entry.op).then(
      (r) => r,
      (e: unknown) =>
        isRedirect(e) ? ("signed-out" as const) : isNetworkError(e) ? ("offline" as const) : { ok: false as const, error: "Couldn't save. Try again." },
    );
    inFlight = null;
    // Session expired (Next is going to /login) or no signal: keep it, try later.
    if (result === "signed-out") return;
    if (result === "offline") {
      retryTimer = setTimeout(flush, retryDelay);
      retryDelay = Math.min(retryDelay * 2, 30_000);
      return;
    }
    retryDelay = 2000;
    if (result.ok) {
      failures.delete(entry.id);
      outbox = outbox.map((e) => (e === entry ? { ...e, seq: ++landed } : e));
      sentAny = true;
    } else {
      // Maybe a blip: try a couple more times, then drop it, say so, and load the server's version.
      const n = (failures.get(entry.id) ?? 0) + 1;
      failures.set(entry.id, n);
      if (n <= SERVER_RETRIES) {
        await new Promise((r) => setTimeout(r, 1500 * n));
        continue;
      }
      failures.delete(entry.id);
      outbox = outbox.filter((e) => e !== entry);
      rejectListeners.forEach((l) => l({ op: entry.op, error: result.error }));
      sentAny = true;
    }
    saveOutbox();
    publish();
  }
  // All sent: get the server's version (positions, other devices' changes).
  if (sentAny) {
    if (refreshAfterFlush) clearTimeout(refreshAfterFlush);
    refreshAfterFlush = setTimeout(() => void refresh(true), 300);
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
 * Fetch the user's data from the server. Skipped when fetched in the last few
 * seconds (unless `force`) or while offline. Changes sent while a fetch runs
 * stay applied on top of its reply until a later fetch covers them. A forced
 * fetch asked for while another runs waits and fetches again, since the running
 * one may have started before the change the caller is waiting for.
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
  const covered = landed;
  lastFetch = Date.now();
  fetching = (async () => {
    setStatus({ fetching: true });
    let res: Response;
    try {
      res = await fetch("/api/replica", { cache: "no-store", credentials: "same-origin" });
    } catch {
      return setStatus({ fetching: false, error: base ? null : "offline" });
    }
    // Signed out (401, or the proxy redirected to /login): the page itself goes to the login screen.
    if (res.status === 401 || res.redirected) return setStatus({ fetching: false });
    if (!res.ok) return setStatus({ fetching: false, error: base ? null : "failed" });
    let next: Replica;
    try {
      next = (await res.json()) as Replica;
    } catch {
      return setStatus({ fetching: false, error: base ? null : "failed" });
    }
    if (userId !== forUser || next.userId !== forUser) return setStatus({ fetching: false });
    base = next;
    write(BASE_KEY(forUser), next);
    outbox = outbox.filter((e) => e.seq === undefined || e.seq > covered);
    saveOutbox();
    status = { ...status, fetching: false, error: null };
    publish();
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
