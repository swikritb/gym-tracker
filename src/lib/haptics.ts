/** A short buzz on phones that support it (Android; iPhones ignore it). */
export function buzz(pattern: number | number[] = 12) {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(pattern);
}
