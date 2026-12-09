/** 82.5 → "82.5", 80 → "80" */
export function formatKg(value: number): string {
  return String(Math.round(value * 10) / 10);
}

export function formatRepRange(min: number, max: number): string {
  return min === max ? String(min) : `${min}–${max}`;
}

/** "4 × 6–8" */
export function formatTarget(sets: number, repMin: number, repMax: number): string {
  return `${sets} × ${formatRepRange(repMin, repMax)}`;
}

export function initials(name: string | null | undefined, fallback = "?"): string {
  if (!name) return fallback;
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || fallback
  ).slice(0, 2);
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}
