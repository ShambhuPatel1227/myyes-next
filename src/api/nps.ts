import { queryOptions } from "@tanstack/react-query";
import type { z } from "zod";
import {
  npsComments,
  npsQuery,
  npsResponses,
  npsScope,
  npsSummary,
  staffNps,
  type NpsListQuery,
  type NpsQuery,
} from "@/domain/client-nps";
import type { User } from "@/domain/myyes";
import { read } from "./orders";
import { api, retryOutages as retry } from "./platform";

/** Keyed by person under "platform", which sign-out clears, and by what they may see. */
const options = <T extends z.ZodType>(user: User, what: unknown[], schema: T, url: string) =>
  queryOptions({
    queryKey: ["platform", user.email, "nps", ...npsScope(user), ...what],
    queryFn: () => read(schema, api("clientadmin", `/nps${url}`)),
    retry,
  });

export const npsSummaryOptions = (user: User, query: NpsQuery) =>
  options(user, ["summary", query], npsSummary, npsQuery(query));
export const npsCommentsOptions = (user: User, query: NpsListQuery) =>
  options(user, ["comments", query], npsComments, `/comments${npsQuery(query)}`);
export const npsResponsesOptions = (user: User, query: NpsListQuery) =>
  options(user, ["responses", query], npsResponses, `/responses${npsQuery(query)}`);

export const staffNpsOptions = (user: User) =>
  queryOptions({
    queryKey: ["platform", user.email, "staff-nps", ...npsScope(user)],
    queryFn: () => read(staffNps, api("superadmin", "/staff/nps")),
    retry,
  });
