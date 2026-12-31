/**
 * Calendar days as plain YYYY-MM-DD text. Every sum is done in UTC on the day itself, so no time
 * zone can move a chosen date to the day before or after.
 */
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const pad = (n: number) => String(n).padStart(2, "0");
const at = (day: string) => new Date(`${day}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** The day for these numbers, or null when there is no such day (such as February 30). */
function real(year: number, month: number, date: number): string | null {
  if (year < 1900 || year > 2199) return null;
  const day = `${year}-${pad(month)}-${pad(date)}`;
  const parsed = at(day);
  return !Number.isNaN(parsed.getTime()) && iso(parsed) === day ? day : null;
}

export const isDay = (text: string | null | undefined): text is string => {
  const m = DAY.exec(text ?? "");
  return Boolean(m && real(Number(m[1]), Number(m[2]), Number(m[3])));
};

/** YYYY-MM-DD as people type it here: MM/DD/YYYY. */
export function typedDay(day: string | null | undefined): string {
  const m = DAY.exec(day ?? "");
  return m ? `${m[2]}/${m[3]}/${m[1]}` : "";
}

/**
 * Reads MM/DD/YYYY, eight digits, or a pasted YYYY-MM-DD. `finished` also accepts a two-digit
 * year; while somebody is still typing, "12/31/20" is only half of "12/31/2026".
 */
export function parseDay(text: string, finished = false): string | null {
  const t = text.trim();
  if (isDay(t)) return t;
  const m =
    /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/.exec(t) ?? /^(\d{2})(\d{2})(\d{4})$/.exec(t);
  if (!m?.[3]) return null;
  if (m[3].length === 2 && !finished) return null;
  const year = Number(m[3]) + (m[3].length === 2 ? 2000 : 0);
  return real(year, Number(m[1]), Number(m[2]));
}

/** Adds the slashes while somebody types digits. Deleting is left alone. */
export function maskDay(next: string, before: string): string {
  const text = next.replace(/[^\d/.-]/g, "").slice(0, 10);
  if (text.length <= before.length) return text;
  return text.replace(/^(\d{2})$|^(\d{1,2}\/\d{2})$/, "$1$2/").replace(/\/{2,}/g, "/");
}

export function addDays(day: string, count: number): string {
  const d = at(day);
  d.setUTCDate(d.getUTCDate() + count);
  return iso(d);
}

/** The same date in another month, or that month's last day when it is shorter. */
export function addMonths(day: string, count: number): string {
  const d = at(day);
  const date = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + count);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(date, last));
  return iso(d);
}

/** Six weeks from Sunday that hold the month of `day`. */
export function monthDays(day: string): string[] {
  const first = `${day.slice(0, 7)}-01`;
  const start = addDays(first, -at(first).getUTCDay());
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

export const weekday = (day: string) => at(day).getUTCDay();

export const inLimits = (day: string, min?: string | null, max?: string | null) =>
  (!min || day >= min) && (!max || day <= max);

/** The allowed day closest to `day`. */
export const clampDay = (day: string, min?: string | null, max?: string | null) =>
  min && day < min ? min : max && day > max ? max : day;
