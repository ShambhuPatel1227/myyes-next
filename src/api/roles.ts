import { queryOptions } from "@tanstack/react-query";
import type { ClientPage, Permission, Role, RoleScope } from "@/domain/roles";
import type { SessionArea } from "@/domain/platform-contract";
import { api, ApiError, getProfile } from "./platform";

/** Bad requests and refusals give the same answer again; only outages are worth a retry. */
const retry = (count: number, error: Error) =>
  count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500);

/** Keyed by person, so the next one to sign in never sees the last one's answers. */
const key = (email: string, what: string) => ["platform", email, what] as const;

export const profileOptions = (email: string) =>
  queryOptions({ queryKey: key(email, "me"), queryFn: () => getProfile("superadmin"), retry });
/** Client Admins read roles too, for the users they manage. The rest of this file is staff only. */
export const rolesOptions = (email: string, area: SessionArea = "superadmin") =>
  queryOptions({
    queryKey: key(email, "roles"),
    queryFn: () => api<Role[]>(area, "/roles"),
    retry,
  });
export const permissionsOptions = (email: string) =>
  queryOptions({
    queryKey: key(email, "permissions"),
    queryFn: () => api<Permission[]>("superadmin", "/permissions"),
    retry,
  });

export type RoleSaved = Omit<Role, "assignable">;
export interface NewRole {
  code: string;
  name: string;
  description: string;
  userType: Role["userType"];
  /** Staff roles only: the platform refuses a scope on client roles. */
  scope?: RoleScope;
  permissions: string[];
}
export type RolePatch = Partial<{
  name: string;
  description: string;
  scope: RoleScope;
  isActive: boolean;
}>;

export const createRole = (body: NewRole) =>
  api<RoleSaved>("superadmin", "/roles", { method: "POST", body });
export const updateRole = (id: number, body: RolePatch) =>
  api<RoleSaved>("superadmin", `/roles/${id}`, { method: "PATCH", body });
/** `version` is the role's version when editing began; the platform answers 409 if it moved on. */
export const saveRolePermissions = (id: number, permissions: string[], version: number) =>
  api<RoleSaved>("superadmin", `/roles/${id}/permissions`, {
    method: "PUT",
    body: { permissions, version },
  });

export const clientListOptions = (email: string) =>
  queryOptions({
    queryKey: key(email, "clients"),
    queryFn: async () =>
      (await api<{ clients: { id: number; name: string }[] }>("superadmin", "/access/scope"))
        .clients,
    retry,
  });
export const clientPagesOptions = (email: string, clientId: number) =>
  queryOptions({
    queryKey: [...key(email, "client-pages"), clientId] as const,
    queryFn: () => api<ClientPage[]>("superadmin", `/clients/${clientId}/pages`),
    retry,
  });
export const saveClientPages = (
  clientId: number,
  pages: Pick<ClientPage, "code" | "isEnabled">[],
) =>
  api<ClientPage[]>("superadmin", `/clients/${clientId}/pages`, { method: "PUT", body: { pages } });
