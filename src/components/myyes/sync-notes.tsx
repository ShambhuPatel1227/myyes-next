"use client";

import { TriangleAlert } from "lucide-react";
import type { Freshness } from "@/domain/client-dashboard";
import { stamp } from "./use-orders";

/** The last time each source arrived, never the time this page was drawn. */
export function Updated({ freshness: { headcount, orders } }: { freshness: Freshness }) {
  const parts = [
    headcount && `Headcount ${headcount.lastUpdated ? stamp(headcount.lastUpdated) : "not yet"}`,
    orders && `Orders ${orders.lastUpdated ? stamp(orders.lastUpdated) : "not yet"}`,
  ].filter(Boolean);
  if (!parts.length) return null;
  return (
    <span className="last-updated">
      <i />
      Updated: {parts.join(" · ")} MT
    </span>
  );
}

export function SyncWarning({ freshness }: { freshness: Freshness }) {
  const late = [
    freshness.headcount?.updateFailed && "headcount",
    freshness.orders?.updateFailed && "orders",
  ].filter(Boolean);
  if (!late.length) return null;
  return (
    <p className="tracker-notice roster-warning" role="status">
      <TriangleAlert size={16} aria-hidden="true" />
      The latest update of {late.join(" and ")} did not finish, so these are the last complete
      numbers.
    </p>
  );
}
