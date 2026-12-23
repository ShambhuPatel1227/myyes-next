import { describe, expect, it } from "vitest";
import { NOW, seedTickets, type Ticket } from "@/api/mock";
import { FUTURE_COMP, SITE_A, futureAssociates, futureReqs } from "@/api/future-comp";
import type { Location } from "@/api/admin-mock";
import {
  backfillOrder,
  endAssignments,
  pendingReleases,
  releaseEvents,
  releaseOf,
  releaseProblems,
  releaseTickets,
  replacementFor,
} from "@/domain/release";
import { requestType } from "@/domain/orders";
import { findClientOrder, nextShift } from "@/domain/tracker";

const req = futureReqs.find((r) => r.id === "48160")!;
const source = seedTickets.find((t) => t.orderNumber === "48160");
const [one, two] = futureAssociates.filter((a) => a.order === "48160") as [
  (typeof futureAssociates)[number],
  (typeof futureAssociates)[number],
];
const input = {
  associates: [one.id, two.id],
  lastDay: "2026-12-10",
  reason: "Attendance",
  rehire: "No" as const,
  notes: "",
  replace: true,
  replacements: "2",
  neededBy: "2026-12-14",
};
const ctx = {
  tickets: seedTickets,
  company: FUTURE_COMP,
  author: "Dana Cole",
  email: "dana.cole@example.test",
  destination: {
    location: { name: SITE_A } as Location,
    branch: "Valley branch",
    email: "orders-valley@example.test",
    pending: false,
  },
  now: NOW,
  date: "Dec 10, 2026",
};
const send = (patch: Partial<typeof input> = {}) => {
  const r = releaseTickets({ ...input, ...patch }, req, source, futureAssociates, ctx);
  if (r.problem !== null) throw new Error(r.problem);
  return r;
};
const db = { reqs: futureReqs, associates: futureAssociates };
const job = (d: typeof db) => d.reqs.find((r) => r.id === "48160")!;

describe("release and replace", () => {
  it("creates a removal request and a linked replacement order on the same terms", () => {
    const { removal, replacement } = send();
    expect(requestType(removal)).toBe("Removal");
    expect(removal.workers?.map((w) => w.name)).toEqual([one.name, two.name]);
    expect(replacement).toMatchObject({ subject: "Line Worker", location: SITE_A });
    expect(replacement?.request).toMatchObject({
      positions: 2,
      pay: source?.request?.pay,
      shift: source?.request?.shift,
      start: "2026-12-14",
      replacementFor: removal.id,
      source: "48160",
    });
    expect(replacementFor([replacement!], removal.id)?.id).toBe(replacement!.id);
    expect(send({ replace: false }).replacement).toBeUndefined();
  });
  it("asks for what is missing and never replaces more than leave", () => {
    const bad = releaseProblems({ ...input, associates: [], reason: "", rehire: "" as never }, NOW);
    expect(Object.keys(bad).sort()).toEqual(["associates", "reason", "rehire"]);
    expect(releaseProblems({ ...input, replacements: "3" }, NOW).replacements).toBeTruthy();
    expect(releaseProblems({ ...input, reason: "Other" }, NOW).notes).toBeTruthy();
    expect(releaseProblems({ ...input, neededBy: "" }, NOW).neededBy).toBeTruthy();
    expect(releaseProblems({ ...input, replace: false, neededBy: "" }, NOW)).toEqual({});
  });
  it("does not release the same person twice", () => {
    const { removal } = send();
    const tickets = [removal, ...seedTickets];
    expect(pendingReleases(tickets, "48160")).toHaveLength(1);
    const again = releaseTickets(input, req, source, futureAssociates, { ...ctx, tickets });
    expect(again.problem).toContain("already being released");
  });
  it("ends the assignments once, keeping the positions that are replaced", () => {
    const { removal, replacement } = send();
    const r = releaseOf(removal, futureAssociates, [replacement!])!;
    const after = endAssignments(db, r.order, r.associates, r.replace, NOW);
    expect(job(after)).toMatchObject({ positions: 6, filled: 4 });
    expect(after.associates.filter((a) => a.status === "Ended")).toHaveLength(2);
    expect(endAssignments(after, r.order, r.associates, r.replace, NOW)).toEqual(after);
    const found = findClientOrder(
      "JO-48160",
      [replacement!, removal, ...seedTickets],
      after.reqs,
      FUTURE_COMP,
      null,
    );
    if (found.state !== "ok") throw new Error(found.state);
    expect(found.order.replacedBy).toBe(replacement!.id);
    expect(nextShift(found.order, after.associates, NOW)!.roster).toHaveLength(4);
  });
  it("drops positions nobody replaces, and ends the order when none are left", () => {
    const ids = [one.id, two.id];
    expect(job(endAssignments(db, "48160", ids, 0, NOW))).toMatchObject({
      positions: 4,
      filled: 4,
    });
    const all = futureAssociates.filter((a) => a.order === "48160").map((a) => a.id);
    expect(job(endAssignments(db, "48160", all, 0, NOW)).closed).toBe(NOW);
  });
  it("finds the job order of a removal sent from the general form", () => {
    const t = { id: "AR-1", client: FUTURE_COMP, workers: [{ name: one.name }] } as Ticket;
    expect(releaseOf(t, futureAssociates, [])).toEqual({
      order: "48160",
      associates: [one.id],
      replace: 0,
    });
  });
  it("tells the story newest first", () => {
    const { removal, replacement } = send();
    const done = {
      at: NOW,
      by: "Priya Shah",
      staff: true,
      public: true,
      type: "Completed",
      text: "",
    };
    const texts = releaseEvents([replacement!, { ...removal, events: [done] }], "48160").map(
      (e) => e.text,
    );
    expect(texts[0]).toContain("YES ended the assignments of");
    expect(texts[1]).toBe("Dana Cole requested 2 replacements");
    expect(texts[2]).toContain("asked to release");
  });
});

describe("keep this order filled", () => {
  it("requests one replacement on the same terms when an assignment ends", () => {
    const { author: _author, ...auto } = ctx;
    const r = backfillOrder({ ...req, keepFilled: "Marco Diaz" }, source, ["Tom R."], auto);
    if (r.problem !== null) throw new Error(r.problem);
    expect(r.value).toMatchObject({ author: "Marco Diaz", subject: "Line Worker" });
    expect(r.value.request).toMatchObject({
      positions: 1,
      pay: source?.request?.pay,
      source: "48160",
      auto: "Tom R.",
      start: "2026-12-11",
    });
    expect(releaseEvents([r.value], "48160")[0]?.text).toBe(
      "Replacement requested automatically after Tom R.'s assignment ended",
    );
    const after = endAssignments(db, "48160", [two.id], 1, NOW);
    expect(job(after)).toMatchObject({ positions: 6, filled: 5 });
  });
});
