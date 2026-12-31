import { queryOptions } from "@tanstack/react-query";
import type { z } from "zod";
import {
  associateDetail,
  associateNotes,
  associateRating,
  conversionList,
  favoriteAnswer,
  rosterPage,
  rosterQuery,
  type RosterQuery,
} from "@/domain/client-headcount";
import { read } from "./orders";
import { api, apiFile, retryOutages as retry } from "./platform";

/** Keyed by person under "platform", which sign-out clears. */
export const headcountKey = (email: string) => ["platform", email, "headcount"] as const;
const options = <T extends z.ZodType>(email: string, what: unknown[], schema: T, url: string) =>
  queryOptions({
    queryKey: [...headcountKey(email), ...what],
    queryFn: () => read(schema, api("clientadmin", `/headcount${url}`)),
    retry,
  });

export const rosterOptions = (email: string, query: RosterQuery, page: number, pageSize: number) =>
  options(
    email,
    ["list", query, page, pageSize],
    rosterPage,
    rosterQuery(query, { page, pageSize }),
  );
export const associateOptions = (email: string, id: number) =>
  options(email, ["one", id], associateDetail, `/associates/${id}`);
export const conversionOptions = (email: string, siteId?: number) =>
  options(
    email,
    ["conversions", siteId],
    conversionList,
    `/conversions${siteId ? `?siteId=${siteId}` : ""}`,
  );

export const exportRoster = (query: RosterQuery) =>
  apiFile("clientadmin", `/headcount/export${rosterQuery(query)}`);
export const addNote = (id: number, body: string) =>
  read(
    associateNotes,
    api("clientadmin", `/headcount/associates/${id}/notes`, { method: "POST", body: { body } }),
  );
export const saveRating = (
  id: number,
  body: { ratings: { categoryId: number; rating: number }[]; feedback?: string },
) =>
  read(
    associateRating,
    api("clientadmin", `/headcount/associates/${id}/rating`, { method: "PUT", body }),
  );
export const setFavorite = (id: number, favorite: boolean) =>
  read(
    favoriteAnswer,
    api("clientadmin", `/headcount/associates/${id}/favorite`, {
      method: "PUT",
      body: { favorite },
    }),
  );
