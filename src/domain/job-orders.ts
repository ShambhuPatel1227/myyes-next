import type { JobStatus, Requisition } from "@/api/orders-mock";

/** Avionté job orders: numbers and status, as both sides show them. */
export const jobNo = (id: string) => `JO-${id}`;
export const jobStatus = (r: Pick<Requisition, "job" | "closed">): JobStatus =>
  r.closed ? "Closed" : (r.job ?? "Open");

/** The next free job number; a number is never used twice. */
export function nextJobId(reqs: Pick<Requisition, "id">[], floor = 48229): string {
  const used = new Set(reqs.map((r) => r.id));
  let n = floor + 1;
  while (used.has(String(n))) n += 1;
  return String(n);
}

/**
 * A client's own records when it has any; otherwise the shared sample list, which the first two
 * sample clients use.
 */
export function forClient<T extends { client?: string }>(list: T[], company: string): T[] {
  const own = list.filter((x) => x.client === company);
  return own.length ? own : list.filter((x) => !x.client);
}
