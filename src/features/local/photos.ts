"use client";

/**
 * Exercise photos picked while offline (or not yet uploaded), kept in
 * IndexedDB — too big for localStorage — until the server has them. Keys are
 * referenced by the outbox's `exercise` ops; anything else is pruned.
 */
import { useEffect, useState } from "react";
import { uuid } from "@/lib/uuid";
import { LOCAL_PHOTO } from "./ops";

const DB = "repslift-photos";
const STORE = "photos";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const req = run(t.objectStore(STORE));
      t.oncomplete = () => resolve(req ? req.result : undefined);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

/** Photos younger than this are never pruned: their change may not be queued yet (or another tab's copy of the queue is behind). */
const GRACE_MS = 60 * 60_000;
type Stored = { blob: Blob; at: number };

/** Keep a photo on the phone; returns its key. */
export async function putPhoto(blob: Blob): Promise<string> {
  const key = uuid();
  await tx("readwrite", (s) => s.put({ blob, at: Date.now() } satisfies Stored, key));
  return key;
}

/** The photo, or null if it isn't kept (any more). Throws if it can't be read right now. */
export async function getPhoto(key: string): Promise<Blob | null> {
  const stored = (await tx<Stored>("readonly", (s) => s.get(key))) as Stored | undefined;
  return stored?.blob ?? null;
}

/** Drop every photo the outbox no longer needs (older ones only). */
export async function prunePhotos(keep: ReadonlySet<string>) {
  try {
    const db = await open();
    const old = Date.now() - GRACE_MS;
    await new Promise<void>((resolve, reject) => {
      const t = db.transaction(STORE, "readwrite");
      const req = t.objectStore(STORE).openCursor();
      req.onsuccess = () => {
        const c = req.result;
        if (!c) return;
        const value = c.value as Stored;
        if (!keep.has(String(c.key)) && value.at < old) c.delete();
        c.continue();
      };
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
    }).finally(() => db.close());
  } catch {}
}

/** Signed out: no photos kept. */
export function clearPhotos() {
  try {
    indexedDB.deleteDatabase(DB);
  } catch {}
}

/**
 * Image URLs for exercises' `imagePath`s: `/photos/<path>` (cacheable, works
 * offline once seen) or, for a photo still on the phone, an object URL.
 */
export function usePhotoUrls(paths: readonly string[]): Record<string, string> {
  const sig = paths
    .filter((p) => p.startsWith(LOCAL_PHOTO))
    .sort()
    .join("|");
  const [local, setLocal] = useState<{ sig: string; urls: Record<string, string> }>({ sig: "", urls: {} });
  useEffect(() => {
    if (!sig) return;
    let alive = true;
    const made: string[] = [];
    void Promise.all(
      sig.split("|").map(async (path) => {
        const blob = await getPhoto(path.slice(LOCAL_PHOTO.length)).catch(() => null);
        if (!blob || !alive) return null;
        const url = URL.createObjectURL(blob);
        made.push(url);
        return [path, url] as const;
      }),
    ).then((pairs) => {
      if (alive) setLocal({ sig, urls: Object.fromEntries(pairs.filter((p) => p !== null)) });
    });
    return () => {
      alive = false;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [sig]);
  // Only URLs made for the current set of photos (older ones are revoked).
  const mine = local.sig === sig ? local.urls : {};
  const urls: Record<string, string> = {};
  for (const p of paths) {
    if (!p.startsWith(LOCAL_PHOTO)) urls[p] = `/photos/${p}`;
    else if (mine[p]) urls[p] = mine[p];
  }
  return urls;
}
