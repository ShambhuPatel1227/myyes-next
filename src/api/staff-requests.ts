import { queryOptions } from "@tanstack/react-query";
import type { z } from "zod";
import {
  associateList,
  bulkAssigned,
  requestQuery,
  staffRequestDetail,
  staffRequestPage,
  type CorrectionField,
  type PersonOutcome,
  type StaffRequest,
  type StaffRequestQuery,
} from "@/domain/request-contract";
import { orderOwners, type Priority } from "@/domain/staff-orders";
import { read } from "./orders";
import { api, retryOutages as retry } from "./platform";

/** Keyed by person under "platform", which sign-out clears. */
export const staffRequestsKey = (email: string) => ["platform", email, "staff-requests"] as const;
const path = (key: string, rest = "") => `/staff/requests/${encodeURIComponent(key)}${rest}`;
const options = <T extends z.ZodType>(email: string, what: unknown[], schema: T, url: string) =>
  queryOptions({
    queryKey: [...staffRequestsKey(email), ...what],
    queryFn: () => read(schema, api("superadmin", url)),
    retry,
  });

export const staffRequestListOptions = (email: string, query: StaffRequestQuery) =>
  options(email, ["list", query], staffRequestPage, `/staff/requests${requestQuery(query)}`);
export const staffRequestOptions = (email: string, key: string) =>
  options(email, ["one", key], staffRequestDetail, path(key));
export const requestOwnersOptions = (email: string, key: string) =>
  options(email, ["one", key, "owners"], orderOwners, path(key, "/owners"));
/** This client's people, to match a name the client typed. */
export const requestAssociatesOptions = (email: string, key: string, search: string) =>
  options(
    email,
    ["one", key, "associates", search],
    associateList,
    path(key, `/associates?${new URLSearchParams({ search })}`),
  );

/** Every change names the version it was based on, so nobody overwrites a colleague. */
type Based = Pick<StaffRequest, "key" | "version">;
const change = ({ key, version }: Based, rest: string, body: object = {}) =>
  read(
    staffRequestDetail,
    api("superadmin", path(key, rest), { method: "POST", body: { version, ...body } }),
  );

export const claimRequest = (r: Based) => change(r, "/claim");
export const assignRequest = (r: Based, userId: number) => change(r, "/assign", { userId });
/** All of them or none: one that changed meanwhile stops the whole batch. */
export const assignRequests = (requests: Based[], userId: number) =>
  read(
    bulkAssigned,
    api("superadmin", "/staff/requests/bulk-assign", {
      method: "POST",
      body: { userId, requests: requests.map(({ key, version }) => ({ key, version })) },
    }),
  );
export const setRequestPriority = (r: Based, priority: Priority) =>
  change(r, "/priority", { priority });
export const replyToRequester = (r: Based, message: string, internal: boolean) =>
  change(r, "/replies", { message, internal });
export const askRequester = (r: Based, message: string) =>
  change(r, "/request-information", { message });
export const endRequest = (r: Based, how: "decline" | "cancel", message: string) =>
  change(r, `/${how}`, { message });
export const closeRequest = (r: Based, message: string, remaining?: string) =>
  change(r, "/close", { message, ...(remaining ? { remaining } : {}) });
export const reopenRequest = (r: Based, reason: string) => change(r, "/reopen", { reason });
export const correctRequest = (
  r: Based,
  body: { field: CorrectionField; value: string; reason: string },
) => change(r, "/correct", body);
export const recordOutcome = (
  r: Based,
  personId: number,
  body: { outcome: PersonOutcome; message: string; associateId?: number },
) => change(r, `/people/${personId}/outcome`, body);
export const completeTask = (r: Based, task: string, done: boolean) =>
  change(r, "/tasks", { task, done });
export const approveHeadcount = (r: Based, stopPostings: boolean) =>
  change(r, "/headcount/approve", { stopPostings });
/** Checks, or sends, the new number in Avionté and then closes the request. */
export const applyHeadcount = (r: Based) => change(r, "/headcount/apply");
