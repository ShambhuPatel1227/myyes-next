import { queryOptions } from "@tanstack/react-query";
import type { z } from "zod";
import {
  dashboardAttention,
  dashboardLayout,
  dashboardLocations,
  dashboardOrders,
  dashboardQuery,
  dashboardReport,
  dashboardSummary,
  dashboardWidgets,
  type DashboardQuery,
} from "@/domain/client-dashboard";
import type { LayoutItem } from "@/domain/dashboard-layout";
import type { User } from "@/domain/myyes";
import { read } from "./orders";
import { api, retryOutages as retry } from "./platform";

/**
 * Each minute while the tab is visible. Nothing is asked while it is hidden; coming back asks once
 * if the numbers are old. Opening the page always asks, because an order may just have been sent.
 */
export const DASHBOARD_REFRESH_MS = 60_000;
const live = {
  refetchInterval: DASHBOARD_REFRESH_MS,
  refetchIntervalInBackground: false,
  refetchOnWindowFocus: true,
  refetchOnMount: "always",
  staleTime: DASHBOARD_REFRESH_MS / 2,
} as const;

/**
 * Keyed by person under "platform", which sign-out clears, and by what they may see: numbers from
 * before an access change are never shown after it.
 */
export const dashboardKey = (user: User) =>
  [
    "platform",
    user.email,
    "dashboard",
    [...(user.permissions ?? user.capabilities ?? [])].sort().join(),
    (user.sites ?? []).join("|"),
  ] as const;

const options = <T extends z.ZodType>(user: User, what: unknown[], schema: T, url: string) =>
  queryOptions({
    queryKey: [...dashboardKey(user), ...what],
    queryFn: () => read(schema, api("clientadmin", `/dashboard${url}`)),
    retry,
    ...live,
  });
const at = (siteId?: number) => (siteId ? `?siteId=${siteId}` : "");

export const dashboardSummaryOptions = (user: User, query: DashboardQuery) =>
  options(user, ["summary", query], dashboardSummary, `/summary${dashboardQuery(query)}`);
export const attentionOptions = (user: User, siteId?: number) =>
  options(user, ["attention", siteId], dashboardAttention, `/attention${at(siteId)}`);
export const followedOrdersOptions = (user: User, siteId?: number) =>
  options(user, ["orders", siteId], dashboardOrders, `/orders${at(siteId)}`);
export const locationsOptions = (user: User, query: Omit<DashboardQuery, "siteId">) =>
  options(user, ["locations", query], dashboardLocations, `/locations${dashboardQuery(query)}`);
/** All widgets on the page in one request. */
export const widgetsOptions = (user: User, query: DashboardQuery, ids: string[]) => {
  const asked = [...ids].sort().join(",");
  return options(
    user,
    ["widgets", query, asked],
    dashboardWidgets,
    `/widgets${dashboardQuery(query, { ids: asked })}`,
  );
};
export const layoutOptions = (user: User) =>
  queryOptions({
    queryKey: [...dashboardKey(user), "layout"],
    queryFn: () => read(dashboardLayout, api("clientadmin", "/dashboard/layout")),
    retry,
    refetchOnMount: "always",
  });

export const saveLayout = (layout: LayoutItem[]) =>
  read(
    dashboardLayout,
    api("clientadmin", "/dashboard/layout", { method: "PUT", body: { layout } }),
  );
export const resetLayout = () =>
  read(dashboardLayout, api("clientadmin", "/dashboard/layout/reset", { method: "POST" }));
/** The numbers for the PDF. The platform records each export. */
export const fetchReport = (query: DashboardQuery) =>
  read(dashboardReport, api("clientadmin", `/dashboard/export${dashboardQuery(query)}`));
