/** Kept free of imports so the login page can use it without loading the app's store. */
export const BASE_PREFIX = "repslift:replica:";

/** Removes every account's data copy from this phone (unsent changes are in the store's outbox, not here). */
export function clearLocalData() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(BASE_PREFIX)) localStorage.removeItem(k);
    }
  } catch {
    // No storage (server) or blocked: nothing kept to clear.
  }
}
