import { queryOptions } from "@tanstack/react-query";
import type { ClientPage, Permission, Role, RoleScope } from "@/domain/roles";
import { api, ApiError, getProfile } from "./platform";

/** Bad requests and refusals give the same answer again; only outages are worth a retry. */
const retry = (count: number, error: Error) =>
  count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500);

/** Keyed by person, so the next one to sign in never sees the last one's answers. */
const key = (email: string, what: string) => ["platform", email, what] as const;

export const profileOptions = (email: string) =>
  queryOptions({ queryKey: key(email, "me"), queryFn: getProfile, retry });
export const rolesOptions = (email: string) =>
  queryOptions({ queryKey: key(email, "roles"), queryFn: () => api<Role[]>("/roles"), retry });
export const permissionsOptions = (email: string) =>
  queryOptions({
    queryKey: key(email, "permissions"),
    queryFn: () => api<Permission[]>("/permissions"),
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

export const createRole = (body: NewRole) => api<RoleSaved>("/roles", { method: "POST", body });
export const updateRole = (id: number, body: RolePatch) =>
  api<RoleSaved>(`/roles/${id}`, { method: "PATCH", body });
/** `version` is the role's version when editing began; the platform answers 409 if it moved on. */
export const saveRolePermissions = (id: number, permissions: string[], version: number) =>
  api<RoleSaved>(`/roles/${id}/permissions`, { method: "PUT", body: { permissions, version } });

export const clientListOptions = (email: string) =>
  queryOptions({
    queryKey: key(email, "clients"),
    queryFn: async () =>
      (await api<{ clients: { id: number; name: string }[] }>("/access/scope")).clients,
    retry,
  });
export const clientPagesOptions = (email: string, clientId: number) =>
  queryOptions({
    queryKey: [...key(email, "client-pages"), clientId] as const,
    queryFn: () => api<ClientPage[]>(`/clients/${clientId}/pages`),
    retry,
  });
export const saveClientPages = (
  clientId: number,
  pages: Pick<ClientPage, "code" | "isEnabled">[],
) => api<ClientPage[]>(`/clients/${clientId}/pages`, { method: "PUT", body: { pages } });
