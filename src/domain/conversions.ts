import type { Associate, Ticket } from "@/api/mock";
import { CLOSED_STATUSES } from "./requests";
import { dateLabel } from "./myyes";
import { submitAssociateRequest } from "./request-intake";

/** Most agreements allow hiring an associate without a fee after this many billed hours. */
export const CONVERSION_HOURS = 480;
/** People close enough to plan for: where the watchlist starts. */
export const WATCH_FROM = 300;
/** The "Within 40 hours" filter, and the dashboard and bell reminder. */
export const SOON_HOURS = 40;
export const NEAR_HOURS = 25;
const DAY = 86400000;

export interface WatchRow {
  associate: Associate;
  billed: number;
  left: number;
  /** Share of 480 hours, 0 to 100. */
  percent: number;
  days: number;
  /** The working day the associate reaches 480 at their recent weekly hours, YYYY-MM-DD. */
  projected: string | null;
  /** A conversion request YES has not finished yet. */
  pending?: Ticket;
}

/** The working day on which the remaining hours are done, counting from the next working day. */
export function projectedDate(left: number, weekly: number, now: string): string | null {
  if (weekly <= 0) return null;
  let rest = Math.ceil(left / (weekly / 5));
  let t = Date.parse(`${now.slice(0, 10)}T12:00:00Z`);
  while (rest > 0) {
    t += DAY;
    const day = new Date(t).getUTCDay();
    if (day !== 0 && day !== 6) rest -= 1;
  }
  return new Date(t).toISOString().slice(0, 10);
}

const conversionsOf = (tickets: Ticket[], id: string) =>
  tickets.filter((t) => t.conversion?.associate === id);
const ended = (t: Ticket) => CLOSED_STATUSES.includes(t.status) || t.status === "Completed";

/** Active associates from 300 up to 480 billed hours, closest first. Finished conversions leave. */
export function watchlist(associates: Associate[], tickets: Ticket[], now: string): WatchRow[] {
  return associates
    .filter((a) => a.status === "Active" && a.weekly !== undefined)
    .filter((a) => a.hours >= WATCH_FROM && a.hours < CONVERSION_HOURS)
    .filter((a) => !conversionsOf(tickets, a.id).some((t) => t.status === "Completed"))
    .map((a) => {
      const left = CONVERSION_HOURS - a.hours;
      const pending = conversionsOf(tickets, a.id).find((t) => !ended(t));
      return {
        associate: a,
        billed: a.hours,
        left,
        percent: Math.round((a.hours / CONVERSION_HOURS) * 100),
        days: Math.max(0, Math.floor((Date.parse(now) - Date.parse(a.start)) / DAY)),
        projected: projectedDate(left, a.weekly ?? 0, now),
        ...(pending ? { pending } : {}),
      };
    })
    .sort((x, y) => x.left - y.left);
}
export const within = (rows: WatchRow[], hours: number) => rows.filter((r) => r.left <= hours);

/** "2 associates are within 25 hours of conversion". */
export const nearLine = (n: number) =>
  `${n} associate${n === 1 ? " is" : "s are"} within ${NEAR_HOURS} hours of conversion`;

export interface ConversionInput {
  effective: string;
  pay: string;
  position: string;
}
/** The AR- request, in the same shape as one sent from the general request form. */
export function conversionTicket(
  f: ConversionInput,
  a: Associate,
  ctx: Omit<Parameters<typeof submitAssociateRequest>[1], "associates">,
) {
  if (f.effective && f.effective < ctx.now.slice(0, 10))
    return { problem: "Choose an effective date from today on." };
  if (conversionsOf(ctx.tickets, a.id).some((t) => !ended(t)))
    return { problem: `YES already has a conversion request for ${a.name}` };
  return submitAssociateRequest(
    {
      associateId: a.id,
      requestType: "Conversion to Hire",
      details: `Please convert ${a.name} to our direct hire${f.effective ? ` from ${dateLabel(f.effective)}` : ""}. ${a.hours} hours billed so far.`,
      priority: "normal",
      values: {
        effective_date: f.effective,
        proposed_salary: f.pay,
        new_position: f.position,
      },
    },
    { ...ctx, associates: [a] },
  );
}
