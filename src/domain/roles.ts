import type { User } from "./myyes";

export type UserType = "client" | "staff";
export type RoleScope = "all" | "branch" | "assigned" | "site";
/** A role as `GET /roles` returns it. */
export interface Role {
  id: number;
  code: string;
  name: string;
  description: string;
  userType: UserType;
  scope: RoleScope;
  isActive: boolean;
  /** Always holds every permission and cannot be edited (Super Admin). */
  isLocked: boolean;
  /** People in this role only see the pages listed for each of them. */
  requiresPageList: boolean;
  permissions: string[];
  /** Whether the signed-in person may give or edit this role. Always false when inactive. */
  assignable: boolean;
  /** Goes up on every change, so a save from an outdated screen is refused. */
  version: number;
}
/** A permission as `GET /permissions` returns it, with its module's details. */
export interface Permission {
  code: string;
  name: string;
  action: string;
  isSensitive: boolean;
  module: string;
  moduleName: string;
  userType: UserType;
  moduleActive: boolean;
  isPage: boolean;
  /** The module this one belongs under, or null. */
  parentModule: string | null;
}
/** A portal page as `GET /clients/:id/pages` returns it. */
export interface ClientPage {
  code: string;
  name: string;
  parentModule: string | null;
  /** The module itself is live. */
  isActive: boolean;
  isEnabled: boolean;
}
export interface Module {
  code: string;
  name: string;
  userType: UserType;
  active: boolean;
  parent: string | null;
  permissions: Permission[];
}

export const SCOPE_LABELS: Record<RoleScope, string> = {
  all: "All clients",
  branch: "Clients in their branches",
  assigned: "Assigned clients only",
  site: "Their own sites",
};
/** The scopes a staff role can have; client roles always work by site. */
export const STAFF_SCOPES = ["assigned", "branch", "all"] as const;

export const actionLabel = (action: string) =>
  action.charAt(0).toUpperCase() + action.slice(1).replaceAll("_", " ");

/** Puts each submodule straight after its parent. One whose parent is not listed keeps its place. */
export function nestSubmodules<T extends { code: string }>(
  items: T[],
  parentOf: (item: T) => string | null,
): T[] {
  const listed = new Set(items.map((item) => item.code));
  const isChild = (item: T) => listed.has(parentOf(item) ?? "");
  return items
    .filter((item) => !isChild(item))
    .flatMap((item) => [item, ...items.filter((child) => parentOf(child) === item.code)]);
}

/** Permissions grouped by module, in the platform's order, with "view" first in each. */
export function groupModules(permissions: Permission[]): Module[] {
  const modules = new Map<string, Module>();
  for (const p of permissions) {
    const found = modules.get(p.module);
    if (found) found.permissions.push(p);
    else
      modules.set(p.module, {
        code: p.module,
        name: p.moduleName,
        userType: p.userType,
        active: p.moduleActive,
        parent: p.parentModule,
        permissions: [p],
      });
  }
  const rank = (p: Permission) => (p.action === "view" ? 0 : 1);
  for (const m of modules.values()) m.permissions.sort((a, b) => rank(a) - rank(b));
  return nestSubmodules([...modules.values()], (m) => m.parent);
}
export const modulesFor = (modules: Module[], userType: UserType) =>
  modules.filter((m) => m.userType === userType);

/** What a role holds. A locked role has everything, including permissions added later. */
export const heldBy = (role: Role, modules: Module[]) =>
  new Set(
    role.isLocked
      ? modulesFor(modules, role.userType).flatMap((m) => m.permissions.map((p) => p.code))
      : role.permissions,
  );

/** How much of a module, or of any list of permissions, is held. */
export function coverage(permissions: Permission[], held: ReadonlySet<string>) {
  const count = permissions.filter((p) => held.has(p.code)).length;
  return {
    count,
    total: permissions.length,
    level: count === 0 ? "none" : count === permissions.length ? "all" : "some",
  } as const;
}
export function roleSummary(role: Role, modules: Module[]) {
  const own = modulesFor(modules, role.userType);
  const held = heldBy(role, modules);
  return {
    ...coverage(
      own.flatMap((m) => m.permissions),
      held,
    ),
    modules: own.filter((m) => m.permissions.some((p) => held.has(p.code))).length,
    ofModules: own.length,
  };
}

export function withPermissions(held: ReadonlySet<string>, codes: string[], on: boolean) {
  const next = new Set(held);
  for (const code of codes) {
    if (on) next.add(code);
    else next.delete(code);
  }
  return next;
}
export const permissionChanges = (before: ReadonlySet<string>, after: ReadonlySet<string>) => ({
  added: [...after].filter((c) => !before.has(c)).length,
  removed: [...before].filter((c) => !after.has(c)).length,
});

/**
 * Client Admins may only manage people who hold nothing they lack themselves. Returns what this
 * client role would hold beyond them or, for the Client Admin role, what other roles would.
 */
export function beyondClientAdmin(role: Role, held: ReadonlySet<string>, roles: Role[]): string[] {
  if (role.userType !== "client") return [];
  if (role.code === "client_admin")
    return [
      ...new Set(
        roles
          .filter((r) => r.userType === "client" && r.isActive && r.id !== role.id)
          .flatMap((r) => r.permissions),
      ),
    ].filter((code) => !held.has(code));
  const admin = roles.find((r) => r.code === "client_admin");
  return admin ? [...held].filter((code) => !admin.permissions.includes(code)) : [];
}

/** Modules whose name matches, or only their matching permissions. */
export function searchModules(modules: Module[], query: string): Module[] {
  const q = query.trim().toLowerCase();
  if (!q) return modules;
  return modules.flatMap((m) => {
    if (m.name.toLowerCase().includes(q)) return [m];
    const permissions = m.permissions.filter((p) =>
      `${p.name} ${p.code} ${p.action}`.toLowerCase().includes(q),
    );
    return permissions.length ? [{ ...m, permissions }] : [];
  });
}

/** The platform's rule for role codes. */
export const ROLE_CODE = /^[a-z][a-z0-9_]{1,49}$/;
/** A role code made from its name: "Night Shift Lead" is `night_shift_lead`. */
export const roleCode = (name: string) =>
  name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^[^a-z]+/, "")
    .slice(0, 50)
    .replace(/_+$/, "");

/** Why the signed-in person cannot change a role, or null. The platform checks again on save. */
export function readOnlyReason(role: Role, ownRoleId: number): string | null {
  if (role.isLocked) return `${role.name} always has every permission and cannot be changed.`;
  if (role.id === ownRoleId) return "This is your own role, so you cannot change it.";
  if (role.isActive && !role.assignable) return "This role has access you do not have.";
  return null;
}

export function staffFromProfile(profile: {
  id?: number;
  email: string;
  firstName: string;
  lastName: string;
  role: { code: string; name: string };
  permissions: string[];
  modules?: import("@/api/platform").EffectiveModule[] | undefined;
  capabilities?: string[] | undefined;
  consoleAdmin?: boolean;
  scope?: { allClients?: boolean; allSites?: boolean };
  clients?: string[];
  previewClients?: string[];
}): User {
  // An empty module list is authoritative even if an older cached field still has entries.
  const held = new Set(profile.permissions);
  const keys = profile.modules?.flatMap((module) =>
    module.permissions
      .filter((permission) => held.has(permission.code))
      .flatMap((permission) => permission.uiKeys),
  );
  return {
    ...(profile.id === undefined ? {} : { id: profile.id }),
    email: profile.email,
    name: `${profile.firstName} ${profile.lastName}`.trim() || profile.email,
    role: profile.role.code,
    roleName: profile.role.name,
    area: "admin",
    flags: [],
    permissions: profile.permissions,
    platformRole: profile.role.code,
    capabilities: keys ? [...new Set(keys)] : (profile.capabilities ?? []),
    consoleAdmin: !!profile.consoleAdmin && (keys === undefined || keys.includes("roles")),
    clients: profile.clients ?? [],
    previewClients: profile.previewClients ?? [],
    allClients: !!profile.scope?.allClients,
  };
}

export function clientFromProfile(profile: import("@/api/platform").Profile): User {
  return {
    ...staffFromProfile(profile),
    area: "portal",
    ...(profile.scope.allSites ? {} : { sites: profile.sites ?? [] }),
  };
}
