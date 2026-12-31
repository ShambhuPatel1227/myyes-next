import { queryOptions } from "@tanstack/react-query";
import type { z } from "zod";
import {
  approvalRule,
  orderDetail,
  orderNextShift,
  orderPage,
  orderPipeline,
  orderQuery,
  orderQuestions,
  orderSummary,
  type OrderQuery,
} from "@/domain/client-orders";
import type { orderBody } from "@/domain/order-form";
import { platformScope } from "@/domain/platform-contract";
import { api, apiFile, ApiError, retryOutages as retry } from "./platform";

/** Keyed by person under "platform", which sign-out clears. */
export const ordersKey = (email: string) => ["platform", email, "orders"] as const;

/** Refuses an answer that does not have the agreed shape, instead of showing half an order. */
export async function read<T extends z.ZodType>(
  schema: T,
  call: Promise<unknown>,
): Promise<z.infer<T>> {
  const result = schema.safeParse(await call);
  if (!result.success)
    throw new ApiError(502, "The platform returned incomplete order data. Please try again.");
  return result.data;
}
const path = (key: string, rest = "") => `/orders/${encodeURIComponent(key)}${rest}`;
const options = <T extends z.ZodType>(email: string, what: unknown[], schema: T, url: string) =>
  queryOptions({
    queryKey: [...ordersKey(email), ...what],
    queryFn: () => read(schema, api("clientadmin", url)),
    retry,
  });

export const orderSitesOptions = (email: string) =>
  queryOptions({
    queryKey: ["platform", email, "order-sites"],
    queryFn: async () => (await read(platformScope, api("clientadmin", "/access/scope"))).sites,
    retry,
  });
export const orderListOptions = (email: string, query: OrderQuery) =>
  options(email, ["list", query], orderPage, `/orders${orderQuery({ page: 1, ...query })}`);
export const orderSummaryOptions = (email: string, siteId?: number) =>
  options(email, ["summary", siteId], orderSummary, `/orders/summary${orderQuery({ siteId })}`);
export const approvalRuleOptions = (email: string) =>
  options(email, ["approval-rule"], approvalRule, "/orders/approval-rule");
export const waitingApprovalOptions = (email: string, siteId?: number) =>
  options(
    email,
    ["waiting", siteId],
    orderPage,
    `/orders?status=waiting_approval&sort=opened&direction=desc&pageSize=25${siteId ? `&siteId=${siteId}` : ""}`,
  );
/** The newest orders of every status, including declined ones the main list leaves out. */
export const recentOrdersOptions = (email: string, siteId?: number) =>
  options(
    email,
    ["recent", siteId],
    orderPage,
    `/orders?status=all&sort=opened&direction=desc&pageSize=50${siteId ? `&siteId=${siteId}` : ""}`,
  );
export const orderOptions = (email: string, key: string) =>
  options(email, ["one", key], orderDetail, path(key));
export const pipelineOptions = (email: string, key: string) =>
  options(email, ["one", key, "pipeline"], orderPipeline, path(key, "/pipeline"));
export const nextShiftOptions = (email: string, key: string) =>
  options(email, ["one", key, "next-shift"], orderNextShift, path(key, "/next-shift"));
/** Recruiting data is copied from Snowflake on a timer, so an open tracker reads it again. */
export const TRACKER_REFRESH_MS = 30_000;
export const questionsOptions = (email: string, key: string) =>
  options(email, ["one", key, "questions"], orderQuestions, path(key, "/questions"));

export const submitOrder = (body: ReturnType<typeof orderBody>, idempotencyKey: string) =>
  read(orderDetail, api("clientadmin", "/orders", { method: "POST", body, idempotencyKey }));
export const replyToOrder = (key: string, message: string) =>
  read(
    orderDetail,
    api("clientadmin", path(key, "/replies"), { method: "POST", body: { message } }),
  );
export const askAboutOrder = (key: string, message: string) =>
  api("clientadmin", path(key, "/questions"), { method: "POST", body: { message } });
/** `shift` is asked only for a job entered in Avionté, which does not say it. */
export const setKeepFilled = (key: string, isOn: boolean, shift?: string) =>
  read(
    orderDetail,
    api("clientadmin", path(key, "/keep-filled"), {
      method: "PUT",
      body: { isOn, ...(shift ? { shift } : {}) },
    }),
  );
export const exportOrders = (query: Pick<OrderQuery, "siteId" | "sort">) =>
  apiFile("clientadmin", `/orders/export${orderQuery(query)}`);
export const saveApprovalRule = (body: { on: boolean; limit: number }) =>
  read(approvalRule, api("clientadmin", "/orders/approval-rule", { method: "PUT", body }));
export const decideOrderApproval = (
  key: string,
  body: { version: number; decision: "approved" | "declined"; comment?: string },
) => read(orderDetail, api("clientadmin", path(key, "/approval"), { method: "POST", body }));
