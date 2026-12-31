import { queryOptions } from "@tanstack/react-query";
import {
  companyHits,
  staffClientDetail,
  staffClientList,
  staffDeployScope,
  type StaffClientDetail,
} from "@/domain/staff-clients";
import { read } from "./orders";
import { api, apiFile, retryOutages as retry } from "./platform";

export const staffClientsKey = (email: string) => ["platform", email, "staff-clients"] as const;

export const staffClientDirectoryOptions = (email: string, search: string) =>
  queryOptions({
    queryKey: [...staffClientsKey(email), "list", search],
    queryFn: () =>
      read(
        staffClientList,
        api("superadmin", `/staff/clients${search ? `?search=${encodeURIComponent(search)}` : ""}`),
      ),
    retry,
  });

export const getStaffClient = (id: number) =>
  read(staffClientDetail, api("superadmin", `/staff/clients/${id}`));

export const staffClientOptions = (email: string, id: number) =>
  queryOptions({
    queryKey: [...staffClientsKey(email), "one", id],
    queryFn: () => read(staffClientDetail, api("superadmin", `/staff/clients/${id}`)),
    retry,
  });

export const companySearchOptions = (email: string, q: string) =>
  queryOptions({
    queryKey: [...staffClientsKey(email), "companies", q],
    queryFn: () =>
      read(companyHits, api("superadmin", `/staff/clients/companies?q=${encodeURIComponent(q)}`)),
    enabled: q.trim().length >= 2,
    retry,
  });

export const staffScopeOptions = (email: string) =>
  queryOptions({
    queryKey: [...staffClientsKey(email), "scope"],
    queryFn: () => read(staffDeployScope, api("superadmin", "/access/scope")),
    retry,
  });

export const exportStaffClients = (search: string) =>
  apiFile(
    "superadmin",
    `/staff/clients/export${search ? `?search=${encodeURIComponent(search)}` : ""}`,
  );

export const deployStaffClient = (body: object) =>
  read(staffClientDetail, api("superadmin", "/staff/clients", { method: "POST", body }));

export const saveStaffClient = (id: number, body: object) =>
  read(staffClientDetail, api("superadmin", `/staff/clients/${id}`, { method: "PATCH", body }));

export const setStaffClientActive = (id: number, active: boolean) =>
  read(
    staffClientDetail,
    api("superadmin", `/staff/clients/${id}/${active ? "activate" : "deactivate"}`, {
      method: "POST",
    }),
  );

export const saveClientPages = (id: number, pages: { code: string; isEnabled: boolean }[]) =>
  api("superadmin", `/clients/${id}/pages`, { method: "PUT", body: { pages } });

export const addClientSite = (id: number, body: object) =>
  read(
    staffClientDetail,
    api("superadmin", `/staff/clients/${id}/sites`, { method: "POST", body }),
  );

export const saveClientSite = (id: number, siteId: number, body: object) =>
  read(
    staffClientDetail,
    api("superadmin", `/staff/clients/${id}/sites/${siteId}`, { method: "PATCH", body }),
  );

export const setClientSiteActive = (id: number, siteId: number, active: boolean) =>
  read(
    staffClientDetail,
    api(
      "superadmin",
      `/staff/clients/${id}/sites/${siteId}/${active ? "activate" : "deactivate"}`,
      { method: "POST" },
    ),
  );

export const selectPreviewClient = (clientId: number) =>
  api("superadmin", "/auth/select-client", { method: "POST", body: { clientId } });

export type { StaffClientDetail };
