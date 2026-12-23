import { describe, expect, it } from "vitest";
import { NOW, seedTickets } from "@/api/mock";
import { seedAdmin } from "@/api/admin-mock";
import { FUTURE_COMP, SITE_A, SITE_B, futureAssociates, futureReqs } from "@/api/future-comp";
import { namesOtherSite, portalHome, siteOfLink } from "@/domain/access";
import { DEMO_PASSWORD, portalSignIn } from "@/domain/auth";
import { can } from "@/domain/myyes";
import { accountStatus, defaultPages, editUser, inviteUser, sitesOf } from "@/domain/settings";

const signIn = (who: string) => {
  const r = portalSignIn({ email: `${who}@example.test`, password: DEMO_PASSWORD }, seedAdmin);
  if (!r.ok) throw new Error(r.error);
  return r.user;
};
const data = { tickets: seedTickets, reqs: futureReqs, associates: futureAssociates };
const sites = [SITE_A, SITE_B];

describe("client roles", () => {
  it("gives each role its default pages", () => {
    const dana = signIn("dana.cole");
    const marco = signIn("marco.diaz");
    const lena = signIn("lena.fischer");
    expect(can(dana, "settings")).toBe(true);
    for (const page of ["dashboard", "orders", "headcount", "write"])
      expect(can(marco, page), page).toBe(true);
    for (const page of ["invoices", "settings", "manage"]) expect(can(marco, page)).toBe(false);
    expect(can(lena, "invoices")).toBe(true);
    for (const page of ["dashboard", "orders", "requests", "write", "settings"])
      expect(can(lena, page), page).toBe(false);
    expect(portalHome(marco).path).toBe("/portal/dashboard");
    expect(portalHome(lena).path).toBe("/portal/invoices");
    expect(defaultPages("HR Director")).toBeNull();
  });
  it("keeps users without a role as they were", () => {
    const jordan = signIn("client-viewer");
    expect(can(jordan, "dashboard")).toBe(true);
    expect(can(jordan, "write")).toBe(false);
  });
});

describe("site security", () => {
  const link = (path: string, search = {}) => siteOfLink(path, search, FUTURE_COMP, sites, data);
  it("knows the site behind a link", () => {
    expect(link("/portal/orders/JO-48177")).toEqual([SITE_B]);
    expect(link("/portal/orders/ORD-1085")).toEqual([SITE_B]);
    expect(link("/portal/orders/JO-48177/release")).toEqual([SITE_B]);
    expect(link("/portal/orders", { location: SITE_B })).toEqual([SITE_B]);
    expect(link("/portal/requests", { ticket: "ORD-1085" })).toEqual([SITE_B]);
    expect(link("/portal/headcount", { associate: "B-205107" })).toEqual([SITE_B]);
    expect(link("/portal/orders/JO-48190")).toEqual([SITE_A]);
    expect(link("/portal/orders/new", { location: "Nowhere" })).toEqual([]);
  });
  it("finds messages about another site", () => {
    const other = (text: string, allowed: string[] | null) =>
      namesOtherSite(text, FUTURE_COMP, allowed, data);
    expect(other("JO-48177 now asks for 4", [SITE_A])).toBe(true);
    expect(other("JO-48190 now asks for 6", [SITE_A])).toBe(false);
    expect(other("JO-48177 now asks for 4", null)).toBe(false);
  });
});

describe("users and access", () => {
  const ctx = { users: seedAdmin.users, client: "futurecomp", now: NOW, id: "PU-9", token: "t" };
  const person = { email: "new@example.test", first: "New", last: "Person", role: "viewer" };
  it("invites someone with a role, sites and pages", () => {
    const r = inviteUser({ ...person, job: "Finance", pages: ["invoices"], sites: ["L4"] }, ctx);
    if (r.problem !== null) throw new Error(r.problem);
    expect(r.value).toMatchObject({
      job: "Finance",
      pages: ["invoices"],
      scope: "one",
      locations: ["L4"],
    });
    expect(inviteUser({ ...person, pages: null, sites: [] }, ctx).problem).toBe(
      "Choose at least one site",
    );
  });
  it("changes sites and role, and reports both", () => {
    const marco = seedAdmin.users.find((u) => u.email === "marco.diaz@example.test")!;
    const r = editUser(
      { first: "Marco", last: "Diaz", job: "Supervisor", pages: marco.pages, sites: "all" },
      { users: seedAdmin.users, client: "futurecomp", id: marco.id, me: "dana.cole@example.test" },
    );
    if (r.problem !== null) throw new Error(r.problem);
    expect(sitesOf(r.value.user)).toBe("all");
    expect(r.value.user.locations).toBeUndefined();
    expect(r.value.changes).toEqual(expect.arrayContaining(["role", "sites"]));
  });
  it("tells an invite from an expired one", () => {
    const status = (who: string) =>
      accountStatus(
        seedAdmin.users.find((u) => u.email === `${who}@example.test`)!,
        NOW,
      );
    expect(status("pat.molina")).toBe("Invited");
    expect(status("owen.reed")).toBe("Invite expired");
    expect(status("dana.cole")).toBe("Active");
  });
});
