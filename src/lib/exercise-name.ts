/** "  Bench   press " → "bench press": for comparing names, ignoring capitals and extra spaces. */
export function normalizeExerciseName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

export function sameExerciseName(a: string, b: string): boolean {
  return normalizeExerciseName(a) === normalizeExerciseName(b);
}

/**
 * Library exercises whose names overlap the typed one (either contains the other),
 * excluding an exact match. For "Did you mean…" hints; needs at least 3 characters.
 */
export function similarExercises<T extends { name: string }>(library: readonly T[], typed: string, limit = 3): T[] {
  const q = normalizeExerciseName(typed);
  if (q.length < 3) return [];
  return library
    .filter((e) => {
      const n = normalizeExerciseName(e.name);
      return n !== q && (n.includes(q) || q.includes(n));
    })
    .slice(0, limit);
}
