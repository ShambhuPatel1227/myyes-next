import { queryOptions } from "@tanstack/react-query";
import type { z } from "zod";
import { orderDetail } from "@/domain/client-orders";
import type { orderBody } from "@/domain/order-form";
import {
  associateList,
  pastWorkerPage,
  requestDetail,
  requestPage,
  requestQuery,
  type RequestQuery,
} from "@/domain/request-contract";
import {
  headcountSent,
  releaseOptions,
  type HeadcountBody,
  type ReleaseBody,
} from "@/domain/order-changes";
import { read } from "./orders";
import { api, retryOutages as retry } from "./platform";

/** Keyed by person under "platform", which sign-out clears. */
export const requestsKey = (email: string) => ["platform", email, "requests"] as const;
const path = (key: string, rest = "") => `/requests/${encodeURIComponent(key)}${rest}`;
const options = <T extends z.ZodType>(email: string, what: unknown[], schema: T, url: string) =>
  queryOptions({
    queryKey: [...requestsKey(email), ...what],
    queryFn: () => read(schema, api("clientadmin", url)),
    retry,
  });

export const requestListOptions = (email: string, query: RequestQuery) =>
  options(email, ["list", query], requestPage, `/requests${requestQuery(query)}`);
export const requestOptions = (email: string, key: string) =>
  options(email, ["one", key], requestDetail, path(key));
/** `past` adds people whose assignment has ended. */
export const associatesOptions = (email: string, past: boolean, search = "") =>
  options(
    email,
    ["associates", past, search],
    associateList,
    `/requests/associates?${new URLSearchParams({ past: String(past), ...(search ? { search } : {}) })}`,
  );

/** People already chosen elsewhere, by number. Those the person may not see are left out. */
export const chosenOptions = (email: string, ids: number[]) =>
  options(
    email,
    ["associates", "chosen", ids],
    associateList,
    `/requests/associates?past=true&ids=${ids.join(",")}`,
  );

export interface PastWorkerQuery {
  search?: string | undefined;
  siteId?: number | undefined;
  minRating?: number | undefined;
  months: number;
  page: number;
}
export const pastWorkersOptions = (email: string, query: PastWorkerQuery) =>
  options(
    email,
    ["past-workers", query],
    pastWorkerPage,
    `/requests/past-workers${requestQuery(query)}`,
  );
/** The people who can be released, from one order or for one associate. */
export const releaseOptionsOptions = (
  email: string,
  from: { orderKey: string } | { associateId: number },
) =>
  options(
    email,
    ["release", from],
    releaseOptions,
    `/requests/release-options?${new URLSearchParams(
      Object.entries(from).map(([key, value]) => [key, String(value)]),
    )}`,
  );

export type SentPerson =
  { associateId: number; placementId?: number | undefined } | { name: string };
export interface QuestionBody {
  subject: string;
  message: string;
  category: string;
  siteId?: number | undefined;
  invoiceNumber?: string | undefined;
}
export interface AssociateBody {
  subtype: string;
  person: SentPerson;
  message: string;
  details: Record<string, string | number | boolean>;
  priority: string;
  siteId?: number | undefined;
}
export interface WorkerBody {
  subtype: "general_request" | "specific_order";
  people: SentPerson[];
  orderKey?: string | undefined;
  jobName?: string | undefined;
  startDate?: string | undefined;
  shift?: string | undefined;
  message?: string | undefined;
  contactName?: string | undefined;
  contactPhone?: string | undefined;
  siteId?: number | undefined;
}
/** The same key and body saves one request, however often it is sent. */
const send = (kind: string, body: object, idempotencyKey: string) =>
  read(
    requestDetail,
    api("clientadmin", `/requests/${kind}`, { method: "POST", body, idempotencyKey }),
  );
export const askQuestion = (body: QuestionBody, key: string) => send("questions", body, key);
export const requestChange = (body: AssociateBody, key: string) => send("associate", body, key);
export const requestWorkers = (body: WorkerBody, key: string) => send("workers", body, key);

/** Releases people and, when asked, orders their replacements. */
export const releasePeople = (body: ReleaseBody, idempotencyKey: string) =>
  read(
    requestDetail,
    // The replacement order is made in the same call.
    api("clientadmin", "/requests/release", {
      method: "POST",
      body,
      idempotencyKey,
      timeoutMs: 60_000,
    }),
  );
export const changeHeadcount = (order: string, body: HeadcountBody, idempotencyKey: string) =>
  read(
    headcountSent,
    api("clientadmin", `/orders/${encodeURIComponent(order)}/headcount-changes`, {
      method: "POST",
      body,
      idempotencyKey,
    }),
  );

export const replyToRequest = (key: string, message: string) =>
  read(
    requestDetail,
    api("clientadmin", path(key, "/replies"), { method: "POST", body: { message } }),
  );
/** Orders replacements for a person who leaves, and returns that order. Repeating it is safe. */
export async function orderReplacement(key: string, body: ReturnType<typeof orderBody>) {
  const request = await read(
    requestDetail,
    api("clientadmin", path(key, "/replacement"), { method: "POST", body, timeoutMs: 60_000 }),
  );
  return read(orderDetail, api("clientadmin", `/orders/${request.replacementOrder}`));
}
