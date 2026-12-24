import { describe, expect, it } from "vitest";
import { withGrants } from "./access-fixture";
import { can } from "@/domain/myyes";
import {
  beyondClientAdmin,
  coverage,
  groupModules,
  heldBy,
  permissionChanges,
  readOnlyReason,
  ROLE_CODE,
  roleCode,
  roleSummary,
  searchModules,
  staffFromProfile,
  withPermissions,
  type Permission,
  type Role,
} from "@/domain/roles";

const permission = (code: string, extra: Partial<Permission> = {}): Permission => {
  const [module = "", action = ""] = code.split(".");
  return {
    code,
    name: `${action} ${module}`,
    action,
    isSensitive: false,
    module,
    moduleName: module,
    userType: "staff",
    moduleActive: true,
    isPage: false,
    parentModule: null,
    ...extra,
  };
};
const modules = groupModules([
  permission("reports.export"),
  permission("reports.view"),
  permission("future.archive"),
  permission("orders.view", { userType: "client" }),
]);
const role = (extra: Partial<Role> = {}): Role => ({
  id: 5,
  code: "reader",
  name: "Reader",
  description: "",
  userType: "staff",
  scope: "assigned",
  isActive: true,
  isLocked: false,
  requiresPageList: false,
  permissions: ["reports.view"],
  assignable: true,
  version: 1,
  ...extra,
});

describe("modules and permissions", () => {
  it("groups whatever the platform sends, view first", () => {
    expect(modules.map((m) => m.code)).toEqual(["reports", "future", "orders"]);
    expect(modules[0]?.permissions.map((p) => p.action)).toEqual(["view", "export"]);
  });
  it("summarises a role against its own kind of modules", () => {
    expect(roleSummary(role(), modules)).toMatchObject({
      count: 1,
      total: 3,
      modules: 1,
      ofModules: 2,
    });
  });
  it("gives a locked role everything, listed or not", () => {
    expect(roleSummary(role({ isLocked: true, permissions: [] }), modules).level).toBe("all");
    expect([...heldBy(role({ isLocked: true }), modules)]).not.toContain("orders.view");
  });
  it("selects, deselects and counts changes", () => {
    const before = heldBy(role(), modules);
    const all = withPermissions(before, ["reports.view", "reports.export"], true);
    expect(coverage(modules[0]!.permissions, all).level).toBe("all");
    expect(permissionChanges(before, all)).toEqual({ added: 1, removed: 0 });
    expect(permissionChanges(all, withPermissions(all, ["reports.view"], false))).toEqual({
      added: 0,
      removed: 1,
    });
    expect(before.size).toBe(1);
  });
  it("searches modules and their permissions", () => {
    expect(searchModules(modules, "reports")[0]?.permissions).toHaveLength(2);
    expect(searchModules(modules, "export").map((m) => m.permissions.length)).toEqual([1]);
    expect(searchModules(modules, "nothing")).toEqual([]);
  });
});

describe("submodules", () => {
  it("lists a submodule under its parent, wherever the platform sends it", () => {
    const nested = groupModules([
      permission("notes.view", { parentModule: "visits" }),
      permission("reports.view"),
      permission("visits.view"),
      permission("lost.view", { parentModule: "not_listed" }),
    ]);
    expect(nested.map((m) => m.code)).toEqual(["reports", "visits", "notes", "lost"]);
  });
});

describe("Client Admin reach", () => {
  const client = (id: number, code: string, permissions: string[]) =>
    role({ id, code, userType: "client", scope: "site", permissions });
  const admin = client(1, "client_admin", ["orders.view", "invoices.view"]);
  const finance = client(2, "finance", ["invoices.view"]);
  const roles = [admin, finance, role()];
  it("warns when a client role would hold more than Client Admin", () => {
    expect(beyondClientAdmin(finance, new Set(["invoices.view"]), roles)).toEqual([]);
    expect(beyondClientAdmin(finance, new Set(["orders.view", "nps.view"]), roles)).toEqual([
      "nps.view",
    ]);
  });
  it("warns when Client Admin would lose what another client role holds", () =>
    expect(beyondClientAdmin(admin, new Set(["orders.view"]), roles)).toEqual(["invoices.view"]));
  it("leaves staff roles alone", () =>
    expect(beyondClientAdmin(role(), new Set(["anything.view"]), roles)).toEqual([]));
});

describe("role rules", () => {
  it.each([
    ["Night Shift Lead", "night_shift_lead"],
    ["  2nd Café / Manager! ", "nd_cafe_manager"],
    ["123", ""],
  ])("makes a code from %j", (name, code) => expect(roleCode(name)).toBe(code));
  it("keeps long codes valid", () =>
    expect(roleCode(`${"a".repeat(49)} manager`)).toMatch(ROLE_CODE));
  it("says why a role cannot be changed", () => {
    expect(readOnlyReason(role(), 1)).toBeNull();
    expect(readOnlyReason(role({ isLocked: true }), 1)).toMatch(/always has every/);
    expect(readOnlyReason(role(), 5)).toMatch(/your own role/);
    expect(readOnlyReason(role({ assignable: false }), 1)).toMatch(/you do not have/);
    // The platform calls every inactive role unassignable, yet it can be reactivated.
    expect(readOnlyReason(role({ assignable: false, isActive: false }), 1)).toBeNull();
  });
});

describe("platform staff in the console", () => {
  const profile = {
    email: "a@yes.example",
    firstName: "Ada",
    lastName: "Demo",
    role: { code: "role_helper", name: "Role Helper" },
    permissions: ["roles.view"],
  };
  it("opens roles to Super Admins only, whatever others hold", () => {
    const user = staffFromProfile(profile);
    expect(user).toMatchObject({ name: "Ada Demo", role: "role_helper", roleName: "Role Helper" });
    expect(can(user, "roles")).toBe(false);
    const all = ["manageStaff", "manageUsers", "systemHealth"];
    expect(can({ ...user, role: "executive", flags: all }, "roles")).toBe(false);
    expect(
      can(staffFromProfile({ ...profile, role: { code: "super_admin", name: "" } }), "roles"),
    ).toBe(false);
    const custom = staffFromProfile({ ...profile, capabilities: ["workspace"] });
    expect(can(custom, "workspace")).toBe(true);
    expect(can(custom, "dashboard")).toBe(false);
    expect(can(custom, "orders-act")).toBe(false);
    const admin = staffFromProfile({
      ...profile,
      consoleAdmin: true,
      role: { code: "super_admin", name: "" },
    });
    expect(can(admin, "roles")).toBe(true);
  });
  it("uses only enabled module actions held by the account", () => {
    const data = {
      ...profile,
      permissions: ["custom.read"],
      capabilities: ["orders-act"],
      modules: [
        {
          code: "custom",
          name: "Custom",
          permissions: [
            { code: "custom.read", action: "view", uiKeys: ["workspace"] },
            { code: "custom.write", action: "edit", uiKeys: ["orders-act"] },
          ],
        },
      ],
    };
    expect(can(staffFromProfile(data), "workspace")).toBe(true);
    expect(can(staffFromProfile(data), "orders-act")).toBe(false);
    expect(can(staffFromProfile({ ...data, modules: [] }), "orders-act")).toBe(false);
    expect(can(staffFromProfile({ ...data, modules: [], consoleAdmin: true }), "roles")).toBe(
      false,
    );
  });
  it("rejects locally supplied role names and flags", () => {
    expect(
      can(
        { ...withGrants("roles"), area: "admin", role: "super_admin", flags: ["manageStaff"] },
        "roles",
      ),
    ).toBe(false);
  });
});
