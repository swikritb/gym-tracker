"use client";

import { useSyncExternalStore } from "react";
import { deleteBodyWeight, saveBodyWeight } from "@/features/body/actions";
import { addItems, deleteExercise, removeFromDay, reorderDay, restoreToDay, saveExercise, setDayTitle } from "@/features/routine/actions";
import { finishWorkout, saveExerciseSets } from "@/features/workout/actions";
import { isNetworkError, isRedirect } from "@/lib/network";
import { apply, keyOf, supersede, withoutExercise, type Op } from "./ops";
import { clearPhotos, getPhoto, prunePhotos } from "./photos";
import { mergeReplica } from "./merge";
import { uuid } from "@/lib/uuid";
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
type Entry = {
  id: string;
  userId: string;
  key: string | null;
  op: Op;
  /** Being sent by some tab: a newer change with the same key goes after it instead of replacing it. */
  sending?: boolean;
  landedAt?: number;
};
export type Rejected = { op: Op; error: string };
export type LocalStatus = { ready: boolean; fetching: boolean; error: "offline" | "failed" | "signed-out" | null };

const BASE_KEY = (userId: string) => `repslift:replica:v1:${userId}`;
const OUTBOX_KEY = "repslift:outbox:v1";
/** The set queue from before this store (one entry per date|exercise): moved into the outbox. */
const LEGACY_SETS_KEY = "repslift:unsynced:v1";
/** Only one tab sends (Web Locks); the others see its progress through storage. */
const SEND_LOCK = "repslift:send";
/** A change failing this many times in a row goes behind the others, so it can't hold them up. */
const STUCK_AFTER = 3;
const REFRESH_EVERY = 10_000;

let userId: string | null = null;
let base: Replica | null = null;
/** In memory, mirrored to localStorage, which is the shared copy: re-read before every change (other tabs). */
let outbox: Entry[] = [];
/** The last outbox write failed (storage full): memory is ahead of storage, so storage isn't re-read. */
let unsaved = false;
let loaded = false;
let status: LocalStatus = { ready: false, fetching: false, error: null };

// What the hooks return, rebuilt in publish().
let view: Replica | null = null;
let pending: Entry[] = [];

let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryDelay = 2000;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;
let lastFetch = 0;
let fetching: Promise<void> | null = null;
/** A forced fetch asked for while another runs: runs after it (that one may predate the change). */
let refetch: Promise<void> | null = null;
/** This tab's send loop is running (or waiting for the lock / to retry): never two at once. */
let running = false;
const failures = new Map<string, number>();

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

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Latest outbox from storage (another tab may have changed it) — unless this tab's copy couldn't be saved. */
function reloadOutbox() {
  if (unsaved) return;
  const stored = read<Entry[]>(OUTBOX_KEY);
  if (stored) outbox = stored;
}

/**
 * Unsent changes are what matter most: if storage is full, the saved copy of
 * the data (re-fetched any time there's signal) makes room for them, and isn't
 * saved again until they fit.
 */
function saveOutbox() {
  if (write(OUTBOX_KEY, outbox)) {
    unsaved = false;
    return;
  }
  clearLocalData();
  unsaved = !write(OUTBOX_KEY, outbox);
}

function saveBase(forUser: string, replica: Replica) {
  if (unsaved) return; // the outbox comes first
  if (!write(BASE_KEY(forUser), replica)) clearLocalData();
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
    return { id: uuid(), userId: e.userId, key: keyOf(op), op };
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
  clearPhotos();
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
  // and goes to the back so it's sent after anything it may depend on (exercise
  // edits keep their place instead: see supersede). One being sent, or already
  // sent, stays: the new one follows it.
  const replaceable = (e: Entry) => key !== null && e.key === key && e.userId === forUser && e.landedAt === undefined && !e.sending;
  mutate((entries) => {
    // A deleted exercise's unsent sets and routine adds would only fail.
    const kept = op.t === "exerciseDelete" ? dropAbout(entries, forUser, op.exerciseId) : entries;
    const older = kept.find(replaceable);
    if (!older) return [...kept, { id: uuid(), userId: forUser, key, op }];
    const { op: merged, inPlace } = supersede(older.op, op);
    const entry: Entry = { id: uuid(), userId: forUser, key, op: merged };
    return inPlace ? kept.map((e) => (e === older ? entry : e)) : [...kept.filter((e) => e !== older), entry];
  });
  flush();
}

/** The user's unsent changes without the parts about this exercise (other changes in the same op stay). */
function dropAbout(entries: Entry[], forUser: string, exerciseId: string): Entry[] {
  return entries.flatMap((e) => {
    if (e.userId !== forUser || e.landedAt !== undefined || e.sending) return [e];
    const op = withoutExercise(e.op, exerciseId);
    return op === null ? [] : op === e.op ? [e] : [{ ...e, op }];
  });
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

/** In order; one that keeps failing goes behind the rest, so it can't hold them up. */
function nextToSend(): Entry | undefined {
  const unsent = outbox.filter((e) => e.userId === userId && e.landedAt === undefined);
  for (const e of unsent) {
    if ((failures.get(e.id) ?? 0) < STUCK_AFTER) return e;
    // A new exercise never gets overtaken: what follows may need it to exist.
    if (e.op.t === "exercise" && e.op.create) return e;
  }
  return unsent[0];
}

async function run() {
  for (;;) {
    reloadOutbox();
    const entry = nextToSend();
    if (!entry) return;
    mutate((entries) => entries.map((e) => (e.id === entry.id ? { ...e, sending: true } : e)));
    const result = await send(entry.op).then(
      (r) => r,
      (e: unknown) => (isRedirect(e) ? ("signed-out" as const) : isNetworkError(e) ? ("offline" as const) : ("error" as const)),
    );
    mutate((entries) => entries.map((e) => (e.id === entry.id ? { ...e, sending: false } : e)));
    // Session expired (Next is going to /login): keep it for the next sign-in.
    if (result === "signed-out") return;
    if (result === "offline") return retryLater();
    if (result !== "error" && result.ok) {
      retryDelay = 2000;
      failures.delete(entry.id);
      const at = Date.now();
      mutate((entries) => entries.map((e) => (e.id === entry.id ? { ...e, landedAt: at } : e)));
      if (result.stale) refreshSoon();
      continue;
    }
    // The server failing (5xx, a passing database error, or this tab runs an
    // older version of the app until it reloads): keep it and try again later —
    // behind the others once it keeps failing. Never lost.
    if (result === "error" || TRANSIENT.test(result.error)) {
      failures.set(entry.id, (failures.get(entry.id) ?? 0) + 1);
      const next = nextToSend();
      if (next && next.id !== entry.id) continue;
      return retryLater();
    }
    // Refused (the server checked it and said no — it would say no again):
    // drop it, say so, and load the server's version.
    failures.delete(entry.id);
    mutate((entries) => entries.filter((e) => e.id !== entry.id));
    // A new exercise the server refused: what was queued for it would only fail too.
    if (entry.op.t === "exercise" && entry.op.create) {
      const forUser = entry.userId;
      const exerciseId = entry.op.exercise.id;
      mutate((entries) => dropAbout(entries, forUser, exerciseId));
    }
    rejectListeners.forEach((l) => l({ op: entry.op, error: result.error }));
    refreshSoon();
  }
}

/** The server's generic "something failed" replies: worth trying again, unlike a refusal. */
const TRANSIENT = /try again/i;

function retryLater() {
  retryTimer = setTimeout(flush, retryDelay);
  retryDelay = Math.min(retryDelay * 2, 60_000);
}

function refreshSoon() {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => void refresh(true), 300);
}

/** `stale`: saved, but the server's version differs from the phone's: fetch it. */
type Result = { ok: true; stale?: boolean } | { ok: false; error: string };
const normal = (r: { ok: boolean; stale?: boolean; error?: string; message?: string; fieldErrors?: Record<string, string[] | undefined> }): Result =>
  r.ok ? { ok: true, stale: r.stale } : { ok: false, error: r.error ?? r.message ?? Object.values(r.fieldErrors ?? {})[0]?.[0] ?? "Couldn't save. Try again." };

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
    case "exercise": {
      const e = op.exercise;
      const form = new FormData();
      form.set("id", e.id);
      form.set("name", e.name);
      form.set("targetSets", String(e.targetSets));
      form.set("repMin", String(e.repMin));
      form.set("repMax", String(e.repMax));
      form.set("notes", e.notes ?? "");
      form.set("removeImage", String(op.removePhoto));
      form.set("create", String(op.create));
      // The photo waits on the phone; if it's gone (storage cleared), the rest is still saved.
      // A failure to read it throws: the change is tried again later, photo and all.
      const photo = op.photo ? await getPhoto(op.photo) : null;
      if (photo) form.set("image", new File([photo], `photo.${photo.type.split("/")[1] ?? "jpg"}`, { type: photo.type }));
      return normal(await saveExercise(form));
    }
    case "exerciseDelete":
      return normal(await deleteExercise(op.exerciseId));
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
    // Only what changed since this copy (its cursor), when there is one.
    const prev = base?.userId === forUser ? base : null;
    try {
      const url = prev?.cursor ? `/api/replica?since=${encodeURIComponent(prev.cursor)}` : "/api/replica";
      res = await fetch(url, { cache: "no-store", credentials: "same-origin" });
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
    // The reply fits the copy it was asked for; if that was swapped meanwhile (another
    // tab saved a newer one), it's dropped — the next fetch asks again.
    if (next.partial && base !== prev) {
      lastFetch = 0;
      return setStatus({ fetching: false });
    }
    const merged = mergeReplica(prev, next);
    base = merged;
    saveBase(forUser, merged);
    status = { ...status, fetching: false, error: null };
    mutate((entries) => entries.filter((e) => e.landedAt === undefined || e.landedAt >= startedAt));
    // Photos the server has by now (or that no change needs) leave the phone.
    void prunePhotos(new Set(outbox.flatMap((e) => (e.op.t === "exercise" && e.op.photo ? [e.op.photo] : []))));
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
