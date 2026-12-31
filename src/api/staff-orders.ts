import { queryOptions } from "@tanstack/react-query";
import type { z } from "zod";
import { jobSettingsRecord, type JobSettingsRecord } from "@/domain/client-job-settings";
import {
  jobDraft,
  orderOwners,
  scopeClientList,
  staffOrderDetail,
  staffOrderPage,
  staffOrderQuery,
  staffQuestion,
  staffQuestionPage,
  type Priority,
  type StaffOrderQuery,
} from "@/domain/staff-orders";
import { read } from "./orders";
import { ApiError, api, retryOutages as retry } from "./platform";

/** Keyed by person under "platform", which sign-out clears. */
export const staffOrdersKey = (email: string) => ["platform", email, "staff-orders"] as const;
export const staffOrderKey = (email: string, id: number) =>
  [...staffOrdersKey(email), "one", id] as const;
const path = (id: number, rest = "") => `/staff/orders/${id}${rest}`;
const options = <T extends z.ZodType>(email: string, what: unknown[], schema: T, url: string) =>
  queryOptions({
    queryKey: [...staffOrdersKey(email), ...what],
    queryFn: () => read(schema, api("superadmin", url)),
    retry,
  });

export const staffClientsOptions = (email: string) =>
  options(email, ["clients"], scopeClientList, "/access/scope");
const settingsPath = (clientId: number) => `/staff/clients/${clientId}/job-settings`;
export const clientJobSettingsOptions = (email: string, clientId: number) =>
  options(email, ["job-settings", clientId], jobSettingsRecord, settingsPath(clientId));
/**
 * Saving replaces all settings and the platform keeps no version of them, so this first checks that
 * nobody saved since they were read. Two people saving in the same moment can still collide.
 */
export async function fillClientJobSettings(clientId: number) {
  return read(
    jobSettingsRecord,
    api("superadmin", `${settingsPath(clientId)}/from-avionte`, { method: "POST" }),
  );
}
export async function saveClientJobSettings(base: JobSettingsRecord, body: object) {
  const url = settingsPath(base.clientId);
  const now = await read(jobSettingsRecord, api("superadmin", url));
  if (now.updatedAt !== base.updatedAt)
    throw new ApiError(
      409,
      "Someone else saved these settings while you were editing. Load the latest and try again.",
    );
  return read(jobSettingsRecord, api("superadmin", url, { method: "PUT", body }));
}
export const staffOrderListOptions = (email: string, query: StaffOrderQuery) =>
  options(email, ["list", query], staffOrderPage, `/staff/orders${staffOrderQuery(query)}`);
export const staffOrderOptions = (email: string, id: number) =>
  options(email, ["one", id], staffOrderDetail, path(id));
export const orderOwnersOptions = (email: string, id: number) =>
  options(email, ["one", id, "owners"], orderOwners, path(id, "/owners"));
export const jobDraftOptions = (email: string, id: number) =>
  options(email, ["one", id, "job-order"], jobDraft, path(id, "/job-order"));
export const staffQuestionsOptions = (email: string, status: "open" | "answered", page: number) =>
  options(
    email,
    ["questions", status, page],
    staffQuestionPage,
    `/staff/order-questions?status=${status}&page=${page}&pageSize=25`,
  );

/** Every change names the version it was based on, so nobody overwrites a colleague. */
const change = (id: number, rest: string, body: { version: number } & Record<string, unknown>) =>
  read(staffOrderDetail, api("superadmin", path(id, rest), { method: "POST", body }));

export const claimOrder = (id: number, version: number) => change(id, "/claim", { version });
/** Claims from the list, which does not carry the version or what this person may do. */
export async function claimFromList(id: number) {
  const order = await read(staffOrderDetail, api("superadmin", path(id)));
  if (!order.actions.includes("claim"))
    throw new ApiError(409, `ORD-${id} can no longer be claimed.`);
  return claimOrder(id, order.version);
}
export const assignOrder = (id: number, version: number, userId: number) =>
  change(id, "/assign", { version, userId });
export const setOrderPriority = (id: number, version: number, priority: Priority) =>
  change(id, "/priority", { version, priority });
export const replyToClient = (id: number, version: number, message: string, internal: boolean) =>
  change(id, "/replies", { version, message, internal });
export const requestInformation = (id: number, version: number, message: string) =>
  change(id, "/request-information", { version, message });
export const declineOrder = (id: number, version: number, message: string) =>
  change(id, "/decline", { version, message });
export const cancelOrder = (id: number, version: number, message: string) =>
  change(id, "/cancel", { version, message });
export const confirmNotCreated = (id: number, version: number, message: string) =>
  change(id, "/job-order/not-created", { version, message });
export const recordJobNumber = (id: number, version: number, jobNumber: number, reason?: string) =>
  change(id, "/job-number", { version, jobNumber, ...(reason ? { reason } : {}) });

export const saveJobDraft = (id: number, version: number, changes: Record<string, unknown>) =>
  read(
    jobDraft,
    api("superadmin", path(id, "/job-order"), { method: "PATCH", body: { version, ...changes } }),
  );
/** The platform signs in to Avionté and waits for its answer, so this can take most of a minute. */
export const approveJobOrder = (id: number, version: number, draftHash: string) =>
  read(
    staffOrderDetail,
    api("superadmin", path(id, "/job-order/approve"), {
      method: "POST",
      body: { version, draftHash },
      timeoutMs: 60_000,
    }),
  );

export const answerQuestion = (id: number, message: string) =>
  read(
    staffQuestion,
    api("superadmin", `/staff/order-questions/${id}/replies`, {
      method: "POST",
      body: { message },
    }),
  );
