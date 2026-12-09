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

/** Keep a photo on the phone; returns its key. */
export async function putPhoto(blob: Blob): Promise<string> {
  const key = uuid();
  await tx("readwrite", (s) => s.put(blob, key));
  return key;
}

export async function getPhoto(key: string): Promise<Blob | null> {
  try {
    return ((await tx<Blob>("readonly", (s) => s.get(key))) as Blob | undefined) ?? null;
  } catch {
    return null;
  }
}

/** Drop every photo the outbox no longer needs. */
export async function prunePhotos(keep: ReadonlySet<string>) {
  try {
    const keys = ((await tx<IDBValidKey[]>("readonly", (s) => s.getAllKeys())) ?? []) as string[];
    const drop = keys.filter((k) => !keep.has(k));
    if (drop.length) await tx("readwrite", (s) => void drop.forEach((k) => s.delete(k)));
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
  const localKeys = paths.filter((p) => p.startsWith(LOCAL_PHOTO)).sort();
  const sig = localKeys.join("|");
  const [local, setLocal] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!sig) return;
    let alive = true;
    const made: string[] = [];
    void Promise.all(
      sig.split("|").map(async (path) => {
        const blob = await getPhoto(path.slice(LOCAL_PHOTO.length));
        if (!blob) return null;
        const url = URL.createObjectURL(blob);
        made.push(url);
        return [path, url] as const;
      }),
    ).then((pairs) => {
      if (alive) setLocal(Object.fromEntries(pairs.filter((p) => p !== null)));
    });
    return () => {
      alive = false;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [sig]);
  const urls: Record<string, string> = {};
  for (const p of paths) {
    if (!p.startsWith(LOCAL_PHOTO)) urls[p] = `/photos/${p}`;
    else if (sig && local[p]) urls[p] = local[p];
  }
  return urls;
}
