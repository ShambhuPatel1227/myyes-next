import { describe, expect, it } from "vitest";
import { NOW, seedTickets } from "@/api/mock";
import { seedAdmin } from "@/api/admin-mock";
import { sampleClients } from "@/api/adoption-mock";
import { adoptionRows, adoptionTotals, offlineProblems, shareOf } from "@/domain/adoption";
import { dueAlerts, hearsClient } from "@/domain/notifications";
import type { OrderView } from "@/domain/orders";

const build = (offline = seedAdmin.offline) =>
  adoptionRows({
    clients: seedAdmin.clients,
    users: seedAdmin.users,
    tickets: seedTickets,
    offline,
    sample: sampleClients,
    now: NOW,
  });

describe("portal adoption", () => {
  it("counts clients and requests for the month", () => {
    const t = adoptionTotals(build());
    expect(t).toMatchObject({ clients: 40, active: 14 });
    expect(t.share).toBe(shareOf(t.portal, t.offline));
    expect(shareOf(0, 0)).toBeNull();
  });
  it("adds a logged request to its client", () => {
    const entry = { ...seedAdmin.offline[0]!, id: "OFF-x", client: "Redwillow Bakery" };
    const row = (list = seedAdmin.offline) => build(list).find((r) => r.name === entry.client)!;
    expect(row([entry, ...seedAdmin.offline]).offline).toBe(row().offline + 1);
    const old = { ...entry, at: "2026-11-30" };
    expect(row([old, ...seedAdmin.offline]).offline).toBe(row().offline);
  });
  it("checks the log form", () => {
    const ok = { client: "X", channel: "Phone", type: "Question", at: "2026-12-10", note: "" };
    expect(offlineProblems(ok, NOW)).toEqual({});
    expect(offlineProblems({ ...ok, at: "2026-12-11" }, NOW).at).toBeTruthy();
    expect(Object.keys(offlineProblems({ ...ok, client: "", type: "" }, NOW))).toEqual([
      "client",
      "type",
    ]);
  });
});

describe("notifications", () => {
  it("sends new requests to assigned staff with notifications on", () => {
    const hears = (who: string) =>
      hearsClient(seedAdmin.assignments, seedAdmin.clients, `${who}@example.test`, "Future Comp");
    expect(hears("priya.shah")).toBe(true);
    expect(hears("sam.ortiz")).toBe(false);
    expect(hears("account_manager")).toBe(false);
  });
  it("warns the owner first, then the branch manager", () => {
    const order = (id: string, assignee: string, due: string) =>
      ({
        id,
        assignee,
        branch: "Valley",
        client: "Future Comp",
        ticket: { due },
      }) as unknown as OrderView;
    const work = [
      order("ORD-1", "Priya Shah", "2026-12-10T20:00:00Z"),
      order("ORD-2", "Priya Shah", "2026-12-10T15:00:00Z"),
      order("ORD-3", "", "2026-12-10T20:00:00Z"),
      order("ORD-4", "Priya Shah", "2026-12-11T16:00:00Z"),
    ];
    const ids = (name: string, manager: boolean, branch = "Valley") =>
      dueAlerts(work, { name, branch, manager }, NOW).map((a) => a.id);
    expect(ids("Priya Shah", false)).toEqual(["ORD-2", "ORD-1"]);
    expect(ids("Jordan Blake", true)).toEqual(["ORD-2", "ORD-3"]);
    expect(ids("Marcus Bell", true, "West Valley")).toEqual([]);
    expect(ids("Sam Ortiz", false)).toEqual([]);
  });
});
