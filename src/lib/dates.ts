import type { DateString, Weekday } from "@/types/domain";

const MS_PER_DAY = 86_400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
export const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const WEEKDAY_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export const WEEKDAYS: readonly Weekday[] = [0, 1, 2, 3, 4, 5, 6];

/** Returns a valid IANA timezone, falling back to UTC. */
export function safeTimezone(tz: string | null | undefined): string {
  if (!tz) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

/** Today's date (`YYYY-MM-DD`) in the given timezone. */
export function todayIn(timezone: string, now: Date = new Date()): DateString {
  return toDateStringIn(now, timezone);
}

/** Converts an instant to a calendar date in the given timezone. */
export function toDateStringIn(instant: Date, timezone: string): DateString {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTimezone(timezone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
}

function toUtc(date: DateString): Date {
  return new Date(`${date}T00:00:00Z`);
}

function fromUtc(d: Date): DateString {
  return d.toISOString().slice(0, 10);
}

export function addDays(date: DateString, days: number): DateString {
  return fromUtc(new Date(toUtc(date).getTime() + days * MS_PER_DAY));
}

export function diffDays(a: DateString, b: DateString): number {
  return Math.round((toUtc(a).getTime() - toUtc(b).getTime()) / MS_PER_DAY);
}

/** ISO weekday, Monday = 0. */
export function weekdayOf(date: DateString): Weekday {
  return ((toUtc(date).getUTCDay() + 6) % 7) as Weekday;
}

/** Monday of the week containing `date`. */
export function startOfWeek(date: DateString): DateString {
  return addDays(date, -weekdayOf(date));
}

export function dayOfMonth(date: DateString): number {
  return toUtc(date).getUTCDate();
}

/** "Nov 26" */
export function formatShort(date: DateString): string {
  const d = toUtc(date);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** "Thursday · 3 Dec 2026" */
export function formatLong(date: DateString): string {
  const d = toUtc(date);
  return `${WEEKDAY_LONG[weekdayOf(date)]} · ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "December 2026" from `YYYY-MM` */
export function formatMonth(month: string): string {
  const d = toUtc(`${month}-01`);
  return d.toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function monthOf(date: DateString): string {
  return date.slice(0, 7);
}

export function addMonths(month: string, delta: number): string {
  const d = toUtc(`${month}-01`);
  d.setUTCMonth(d.getUTCMonth() + delta);
  return fromUtc(d).slice(0, 7);
}

export function daysInMonth(month: string): number {
  const d = toUtc(`${month}-01`);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
}

export function isValidMonth(value: string | undefined): value is string {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = toUtc(value);
  return !Number.isNaN(d.getTime()) && fromUtc(d) === value;
}
