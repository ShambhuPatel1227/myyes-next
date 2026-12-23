/**
 * Response-time rule (handoff, confirmed Dec 11): a first response is due 24 working hours after
 * submission, weekends excluded (Friday 3 PM is due Monday 3 PM). Green until 6 hours remain,
 * yellow from 6 hours, red when overdue. Days are Mountain Time days.
 */
export const RESPONSE_HOURS = 24;
export const WARN_HOURS = 6;
const HOUR = 3600000;

const parts = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Denver",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});
/** Weekend flag and milliseconds to the next local midnight for an instant. */
function localDay(ms: number) {
  const p = Object.fromEntries(parts.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const into =
    Number(p["hour"]) * HOUR +
    Number(p["minute"]) * 60000 +
    Number(p["second"]) * 1000 +
    (ms % 1000);
  return { weekend: p["weekday"] === "Sat" || p["weekday"] === "Sun", left: 24 * HOUR - into };
}

/** Add hours, skipping Saturdays and Sundays. */
export function addWorkingHours(iso: string, hours: number): string {
  let t = new Date(iso).getTime();
  let rest = hours * HOUR;
  for (;;) {
    const day = localDay(t);
    if (!day.weekend && rest <= day.left) return new Date(t + rest).toISOString();
    if (!day.weekend) rest -= day.left;
    t += day.left;
  }
}
/** "Mon 3:00 PM" in Mountain Time, for "will review it by ...". */
export const dueText = (iso: string) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Denver",
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  })
    .format(new Date(iso))
    .replace(",", "");
export const responseDue = (opened: string) => addWorkingHours(opened, RESPONSE_HOURS);

/** Working milliseconds from one instant to a later one; 0 when `to` is not after `from`. */
export function workingMs(from: string, to: string): number {
  let t = new Date(from).getTime();
  const end = new Date(to).getTime();
  let sum = 0;
  while (t < end) {
    const day = localDay(t);
    const step = Math.min(day.left, end - t);
    if (!day.weekend) sum += step;
    t += step;
  }
  return sum;
}

function span(ms: number) {
  const minutes = Math.max(1, Math.round(ms / 60000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h${m ? ` ${m}m` : ""}` : `${m}m`;
}

export type DueLight = "green" | "yellow" | "red" | "done" | "none";
export interface DueState {
  light: DueLight;
  /** "Due in 5h 10m", "Overdue 45m", "Responded", "Closed" or "No due time". */
  label: string;
}
/** Countdown and traffic light for a request. Countdown hours are working hours. */
export function dueState(
  t: { due?: string; responded?: string; closed?: string },
  now: string,
): DueState {
  if (t.responded)
    return {
      light: "done",
      label: !t.due || t.responded <= t.due ? "Responded" : "Responded late",
    };
  if (t.closed) return { light: "done", label: "Closed" };
  if (!t.due) return { light: "none", label: "No due time" };
  if (now > t.due) return { light: "red", label: `Overdue ${span(workingMs(t.due, now))}` };
  const left = workingMs(now, t.due);
  return { light: left <= WARN_HOURS * HOUR ? "yellow" : "green", label: `Due in ${span(left)}` };
}
