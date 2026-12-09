import type { FormState } from "./action-state";

export const OFFLINE_MESSAGE = "No connection. Check your signal and try again.";

/**
 * True when a Server Action call failed to reach the server (no signal,
 * flaky gym Wi-Fi). Those throw a TypeError in the browser instead of
 * returning a result.
 */
export function isNetworkError(e: unknown): boolean {
  return e instanceof TypeError || (typeof navigator !== "undefined" && !navigator.onLine);
}

/** Wraps a form Server Action so a lost connection shows a message instead of the error page. */
export function guardForm<A extends unknown[]>(action: (state: FormState, ...args: A) => Promise<FormState>) {
  return async (state: FormState, ...args: A): Promise<FormState> => {
    try {
      return await action(state, ...args);
    } catch (e) {
      if (isNetworkError(e)) return { ok: false, message: OFFLINE_MESSAGE };
      throw e;
    }
  };
}

/** Calls a Server Action; on a lost connection returns `offline` instead of throwing. */
export async function callAction<T>(run: () => Promise<T>, offline: T): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (isNetworkError(e)) return offline;
    throw e;
  }
}
