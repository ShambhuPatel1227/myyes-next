import { queryOptions } from "@tanstack/react-query";
import type { z } from "zod";
import {
  favoriteList,
  favoriteNote,
  pastPage,
  pastQuery,
  ratingsSummary,
  talentRating,
  teamPage,
  teamQuery,
  type PastQuery,
  type TeamQuery,
} from "@/domain/client-ratings";
import { read } from "./orders";
import { api, apiFile, retryOutages as retry } from "./platform";

/** Keyed by person under "platform", which sign-out clears. */
export const ratingsKey = (email: string) => ["platform", email, "ratings"] as const;
const options = <T extends z.ZodType>(email: string, what: unknown[], schema: T, url: string) =>
  queryOptions({
    queryKey: [...ratingsKey(email), ...what],
    queryFn: () => read(schema, api("clientadmin", `/ratings${url}`)),
    retry,
  });
const at = (siteId?: number) => (siteId ? `?siteId=${siteId}` : "");

export const summaryOptions = (email: string, siteId?: number) =>
  options(email, ["summary", siteId], ratingsSummary, `/summary${at(siteId)}`);
export const teamOptions = (email: string, query: TeamQuery, page: number, pageSize: number) =>
  options(
    email,
    ["team", query, page, pageSize],
    teamPage,
    `/team${teamQuery(query, { page, pageSize })}`,
  );
export const favoritesOptions = (email: string, siteId?: number) =>
  options(email, ["favorites", siteId], favoriteList, `/favorites${at(siteId)}`);
export const pastOptions = (email: string, query: PastQuery, page: number, pageSize: number) =>
  options(
    email,
    ["past", query, page, pageSize],
    pastPage,
    `/past${pastQuery(query, { page, pageSize })}`,
  );
export const talentOptions = (email: string, id: number) =>
  options(email, ["one", id], talentRating, `/associates/${id}`);

export const exportTeam = (query: TeamQuery) =>
  apiFile("clientadmin", `/ratings/team/export${teamQuery(query)}`);
export const exportFavorites = (siteId?: number) =>
  apiFile("clientadmin", `/ratings/favorites/export${at(siteId)}`);
export const saveFavoriteNote = (id: number, note: string) =>
  read(
    favoriteNote,
    api("clientadmin", `/ratings/favorites/${id}/note`, { method: "PUT", body: { note } }),
  );
