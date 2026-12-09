/** An error whose message is written for the user and safe to show as-is. */
export class UserError extends Error {}

const NETWORK = /fetch failed|network|ECONN|ETIMEDOUT|ENOTFOUND|timed? ?out|socket/i;

/**
 * Turns a caught server-side error into text for the user. Database and
 * library messages are logged, not shown — they're confusing and can leak
 * internals.
 */
export function toUserMessage(e: unknown, fallback = "Something went wrong. Try again."): string {
  if (e instanceof UserError) return e.message;
  console.error(e);
  if (e instanceof Error && NETWORK.test(e.message)) return "Couldn't reach the server. Try again in a moment.";
  return fallback;
}
