import { queryOptions } from "@tanstack/react-query";
import { fillActivityPage, fillQuery, type FillQuery } from "@/domain/client-fill-activity";
import { read } from "./orders";
import { api, apiFile, retryOutages as retry } from "./platform";

export const fillKey = (email: string) => ["platform", email, "fill-activity"] as const;

export const fillActivityOptions = (email: string, query: FillQuery) =>
  queryOptions({
    queryKey: [...fillKey(email), query],
    queryFn: () => read(fillActivityPage, api("clientadmin", `/fill-activity${fillQuery(query)}`)),
    retry,
  });

export const exportFillActivity = (query: FillQuery) =>
  apiFile("clientadmin", `/fill-activity/export${fillQuery(query)}`);
