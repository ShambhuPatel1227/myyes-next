import { describe, expect, it } from "vitest";
import { NOW, seedTickets } from "@/api/mock";
import { FUTURE_COMP, SITE_A, SITE_B, futureAssociates, futureReqs } from "@/api/future-comp";
import {
  activeOrders,
  clientOrderList,
  currentStep,
  daysOpen,
  dropped,
  findClientOrder,
  nextShift,
  orderActivity,
  pipelineStage,
  shortfall,
  startingShort,
  trackerSteps,
} from "@/domain/tracker";
import { clientOrders } from "@/domain/portal-orders";
import { submitQuestion } from "@/domain/questions";

const find = (id: string, sites: string[] | null = null) =>
  findClientOrder(id, seedTickets, futureReqs, FUTURE_COMP, sites);
const get = (id: string) => {
  const r = find(id);
  if (r.state !== "ok") throw new Error(`${id} ${r.state}`);
  return r.order;
};

describe("order tracker", () => {
  it("keeps requested, filled and open apart, and places the order on the right step", () => {
    const o = get("JO-48190");
    expect([o.requested, o.filled, o.open]).toEqual([4, 2, 2]);
    expect(o.status).toBe("Open");
    expect(trackerSteps(o, NOW).map((s) => s.state)).toEqual([
      "done",
      "done",
      "current",
      "todo",
      "todo",
    ]);
    expect(daysOpen(o, NOW)).toBe(
      clientOrders(futureReqs, FUTURE_COMP, null, NOW).find((r) => r.id === "48190")?.days,
    );
    const full = get("jo-48160");
    expect(trackerSteps(full, NOW).every((s) => s.state === "done")).toBe(true);
    expect(currentStep(full, NOW)).toBe("Working");
    expect(daysOpen(full, NOW)).toBeLessThan(daysOpen({ ...full, open: 1 }, NOW));
  });
  it("opens from the request number too, and limits people to their sites", () => {
    const o = get("JO-48190");
    expect(get(o.ticket!.id).key).toBe("JO-48190");
    expect(find("JO-48177", [SITE_A])).toEqual({ state: "denied", site: SITE_B });
    expect(find("JO-1")).toEqual({ state: "missing" });
    expect(findClientOrder("JO-48190", seedTickets, futureReqs, "Other", null).state).toBe(
      "missing",
    );
  });
  it("shows the pipeline by stage, with people who left counted apart", () => {
    const r = get("JO-48190").req!;
    const n = (k: string) => pipelineStage(r, k);
    expect(
      ["Web Applied", "AI Screened", "Nominated", "Selection Signals", "Placed", "Started"].map(
        (k) => n(k).count,
      ),
    ).toEqual([20, 12, 9, 5, 2, 0]);
    for (const k of ["Nominated", "Selection Signals", "Placed"])
      expect(n(k).people).toHaveLength(n(k).count);
    expect(dropped(r).people).toHaveLength(5);
    expect(dropped(r).reasons.reduce((s, [, c]) => s + c, 0)).toBe(5);
  });
  it("puts everyone placed on the next shift, on a working day", () => {
    const shift = nextShift(get("JO-48190"), futureAssociates, NOW)!;
    expect(shift.date).toBe("2026-12-14");
    expect(shift.roster.map((p) => p.name)).toEqual(["Nina V.", "Luis P."]);
    for (const id of ["JO-48160", "JO-48177", "JO-48214", "JO-48201"]) {
      const o = get(id);
      expect(nextShift(o, futureAssociates, NOW)!.roster).toHaveLength(o.filled);
    }
    const friday = nextShift(get("JO-48160"), futureAssociates, "2026-12-11T17:00:00Z")!;
    expect(friday.date).toBe("2026-12-14");
  });
  it("lists activity newest first and leaves staff notes out", () => {
    const o = get("JO-48190");
    const t = o.ticket!;
    const note = { at: NOW, by: "X", staff: true, public: false, type: "Note", text: "secret" };
    const rows = orderActivity(
      { ...o, ticket: { ...t, events: [...(t.events ?? []), note] } },
      seedTickets,
      NOW,
    );
    expect(rows.map((r) => r.text)).toContain("YES created job order JO-48190");
    expect(rows.map((r) => r.text)).toContain("Nina V. placed");
    expect(JSON.stringify(rows)).not.toContain("secret");
    const times = rows.map((r) => Date.parse(r.at));
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });
  it("sends a question with the order attached, and shows it in the activity", () => {
    const o = get("JO-48190");
    const r = submitQuestion(
      {
        subject: "Who is coming?",
        category: "Orders",
        message: "Names for Monday, please.",
        contextType: "order",
        contextRef: o.req!.id,
      },
      {
        tickets: seedTickets,
        company: FUTURE_COMP,
        author: "Dana Cole",
        location: o.site,
        key: "q_0123456789abcdef",
        now: NOW,
        date: "Dec 10, 2026",
        verify: { canInvoices: false, allLocations: false, invoices: null, lines: () => [] },
      },
    );
    if (r.problem !== null) throw new Error(r.problem);
    expect(r.value.context).toEqual({ type: "order", order: "48190" });
    expect(orderActivity(o, [r.value], NOW)[0]?.detail).toBe("Who is coming?");
  });
  it("lists requests awaiting a job order and flags the ones starting short", () => {
    const list = clientOrderList(seedTickets, futureReqs, FUTURE_COMP, null);
    expect(list.filter((o) => o.status === "Awaiting job order")).toHaveLength(1);
    expect(activeOrders(list)[0]?.open).toBeGreaterThan(0);
    expect(startingShort(list, NOW).map((o) => o.key)).toEqual(["JO-48190"]);
    expect(shortfall(get("JO-48190"), NOW)).toBe("JO-48190 still needs 2 packers for Monday");
    const b = clientOrderList(seedTickets, futureReqs, FUTURE_COMP, [SITE_B]);
    expect(b.every((o) => o.site === SITE_B)).toBe(true);
  });
});
