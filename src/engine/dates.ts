/**
 * Local-date utilities. THE ONLY MODULE allowed to parse/format schedule dates.
 * All schedule dates are "YYYY-MM-DD" strings interpreted in LOCAL time —
 * never `new Date("YYYY-MM-DD")` (that parses as UTC and shifts a day).
 */

export type LocalDate = string; // "YYYY-MM-DD"

export function toKey(d: Date): LocalDate {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Parse a LocalDate into a Date at LOCAL midnight. */
export function parseKey(key: LocalDate): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function todayKey(): LocalDate {
  return toKey(new Date());
}

export function addDays(key: LocalDate, n: number): LocalDate {
  const d = parseKey(key);
  d.setDate(d.getDate() + n);
  return toKey(d);
}

/** Whole days from `from` to `to` (positive = future). Local-date math. */
export function diffDays(from: LocalDate, to: LocalDate): number {
  const ms = parseKey(to).getTime() - parseKey(from).getTime();
  return Math.round(ms / 86_400_000);
}

export function minDate(a: LocalDate, b: LocalDate): LocalDate {
  return a <= b ? a : b;
}

export function maxDate(a: LocalDate, b: LocalDate): LocalDate {
  return a >= b ? a : b;
}

export function formatDisplay(key: LocalDate): string {
  return parseKey(key).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}
