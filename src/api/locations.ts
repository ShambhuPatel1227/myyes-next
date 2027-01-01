import { queryOptions } from "@tanstack/react-query";
import {
  comparisonQuery,
  locationComparison,
  type ComparisonQuery,
} from "@/domain/location-comparison";
import type { User } from "@/domain/myyes";
import { dashboardKey } from "./dashboard";
import { read } from "./orders";
import { api, apiFile, retryOutages as retry } from "./platform";

/** Kept apart per person and by what they may see, like the dashboard. */
export const locationComparisonOptions = (user: User, query: ComparisonQuery) =>
  queryOptions({
    queryKey: [...dashboardKey(user), "location-comparison", query],
    queryFn: () =>
      read(locationComparison, api("clientadmin", `/location-comparison${comparisonQuery(query)}`)),
    retry,
    refetchOnMount: "always",
  });

export const exportLocations = (query: ComparisonQuery) =>
  apiFile("clientadmin", `/location-comparison/export${comparisonQuery(query)}`);
