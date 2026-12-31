import { queryOptions } from "@tanstack/react-query";
import type { z } from "zod";
import {
  endingReviews,
  endingsHistory,
  endingsPage,
  endingsQuery,
  type EndingsQuery,
  type Rehire,
} from "@/domain/client-terms";
import { read } from "./orders";
import { api, apiFile, retryOutages as retry } from "./platform";

/** Keyed by person under "platform", which sign-out clears. */
export const termsKey = (email: string) => ["platform", email, "terms"] as const;
const options = <T extends z.ZodType>(email: string, what: unknown[], schema: T, url: string) =>
  queryOptions({
    queryKey: [...termsKey(email), ...what],
    queryFn: () => read(schema, api("clientadmin", `/terms${url}`)),
    retry,
  });

export const endingsOptions = (
  email: string,
  query: EndingsQuery,
  page: number,
  pageSize: number,
) =>
  options(
    email,
    ["list", query, page, pageSize],
    endingsPage,
    endingsQuery(query, { page, pageSize }),
  );
export const historyOptions = (email: string, siteId?: number) =>
  options(
    email,
    ["history", siteId],
    endingsHistory,
    `/history${siteId ? `?siteId=${siteId}` : ""}`,
  );
export const reviewsOptions = (email: string, id: number) =>
  options(email, ["reviews", id], endingReviews, `/associates/${id}/reviews`);

export const exportEndings = (query: EndingsQuery) =>
  apiFile("clientadmin", `/terms/export${endingsQuery(query)}`);
export const saveReview = (
  id: number,
  body: { rating: number; wouldRehire: Rehire | null; comment: string },
) =>
  read(
    endingReviews,
    api("clientadmin", `/terms/associates/${id}/review`, { method: "PUT", body }),
  );
