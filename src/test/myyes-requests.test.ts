import { describe, expect, it } from "vitest";
import { NOW, seedTickets } from "@/api/mock";
import {
  applyReply,
  canReplyTo,
  normalizeQuery,
  originalFields,
  primaryLink,
  replacementLink,
  replyCopy,
  visibleRequests,
} from "@/domain/requests";

const NN = "Northwind Packaging Co.";
const kinds = ["Question", "New order", "Associate request", "Named workers"];
const base = { company: NN, me: "Dana Whitfield", kinds, scope: "mine" as const };
const byId = (id: string) => seedTickets.find((t) => t.id === id)!;

describe("visible requests", () => {
  it("shows only your own requests unless an admin asks for company orders", () => {
    const mine = visibleRequests(seedTickets, base);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((t) => t.author === "Dana Whitfield" && t.client === NN)).toBe(true);
    const company = visibleRequests(seedTickets, { ...base, scope: "company" });
    expect(company.some((t) => t.kind === "New order" && t.author === "Jordan Lee")).toBe(true);
    expect(company.some((t) => t.kind === "Question" && t.author === "Jordan Lee")).toBe(false);
  });
  it("filters by view, kind and search", () => {
    const closed = visibleRequests(seedTickets, { ...base, view: "closed" });
    expect(
      closed.every((t) =>
        ["Closed", "Resolved", "Intake closed", "Declined", "Cancelled"].includes(t.status),
      ),
    ).toBe(true);
    const open = visibleRequests(seedTickets, { ...base, view: "open" });
    expect(open.some((t) => t.status === "Intake closed")).toBe(false);
    expect(
      visibleRequests(seedTickets, { ...base, kinds: ["Question"] }).every(
        (t) => t.kind === "Question",
      ),
    ).toBe(true);
    expect(normalizeQuery("  #ORD-1101 ")).toBe("ORD-1101");
    expect(normalizeQuery("x".repeat(200))).toHaveLength(120);
    expect(visibleRequests(seedTickets, { ...base, q: "#ord-1102" }).map((t) => t.id)).toEqual([
      "ORD-1102",
    ]);
  });
});

describe("replies", () => {
  it("needs your own ticket and no preview or company scope", () => {
    const t = byId("Q-1042");
    expect(canReplyTo(t, { me: "Dana Whitfield", preview: false, scope: "mine" })).toBe(true);
    expect(canReplyTo(t, { me: "Jordan Lee", preview: false, scope: "mine" })).toBe(false);
    expect(canReplyTo(t, { me: "Dana Whitfield", preview: true, scope: "mine" })).toBe(false);
    expect(canReplyTo(t, { me: "Dana Whitfield", preview: false, scope: "company" })).toBe(false);
  });
  it("trims, checks length and applies status effects", () => {
    const t = byId("Q-1042");
    expect(applyReply(t, "   ", { by: "Dana Whitfield", now: NOW }).problem).toBe(
      "Enter a valid message.",
    );
    expect(applyReply(t, "x".repeat(2001), { by: "Dana Whitfield", now: NOW }).problem).toBe(
      "Enter a valid message.",
    );
    const r = applyReply(t, "  Week ending Dec 6  ", { by: "Dana Whitfield", now: NOW });
    if (r.problem !== null) throw new Error(r.problem);
    expect(t.status).toBe("Needs your reply");
    expect(r.value.status).toBe("YES is reviewing");
    expect(r.value.events?.at(-1)?.text).toBe("Week ending Dec 6");
    const resolved = byId("Q-1054");
    expect(primaryLink(resolved, true)).toBe("Ask a follow-up");
    expect(replyCopy(resolved).label).toBe("Follow up on this question");
    const re = applyReply(resolved, "One more thing", { by: "Dana Whitfield", now: NOW });
    expect(re.problem === null && re.reopened && re.value.status).toBe("YES is reviewing");
    const waiting = byId("Q-1046");
    const same = applyReply(waiting, "ok", { by: "Dana Whitfield", now: NOW });
    expect(same.problem === null && same.value.status).toBe(waiting.status);
  });
});

describe("detail links", () => {
  it("offers replacement staffing once, then the linked order", () => {
    const ar = byId("AR-1048");
    expect(replacementLink(ar, seedTickets, { canReply: true, canOrder: true })?.label).toBe(
      "Request replacement staffing",
    );
    expect(replacementLink(ar, seedTickets, { canReply: true, canOrder: false })).toBeNull();
    expect(
      replacementLink(byId("AR-1060"), seedTickets, { canReply: false, canOrder: false })?.label,
    ).toBe("View replacement order");
    expect(
      replacementLink(byId("AR-1044"), seedTickets, { canReply: true, canOrder: true }),
    ).toBeNull();
  });
  it("lists every original order field", () => {
    const fields = Object.fromEntries(originalFields(byId("ORD-1101")));
    expect(fields).toMatchObject({ "Associates needed": "6", Location: "Salt Lake City DC" });
    expect(fields["Special instructions"]).toBeTruthy();
  });
});
