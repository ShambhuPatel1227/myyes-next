"use client";

import type { ReactNode } from "react";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { CircleDot } from "lucide-react";
import { orderSitesOptions } from "@/api/orders";
import { ORDER_STATUS, orderAccess, type OrderStatus } from "@/domain/client-orders";
import { sessionUser } from "@/domain/myyes";
import { useSearch } from "@/lib/navigation";
import { useDemo } from "./context";
import { Badge, Button, Empty } from "./primitives";

/** The signed-in person and what they may do with orders. */
export function useOrderUser() {
  const demo = useDemo();
  const user = sessionUser(demo.client);
  const previewing = demo.preview || demo.operational;
  return { email: user.email, previewing, access: orderAccess(user, previewing) };
}

/** The person's real sites, and the one the address asks for (`?location=` holds its name). */
export function useOrderSites() {
  const { email, previewing } = useOrderUser();
  const { location } = useSearch();
  const query = useQuery({ ...orderSitesOptions(email), enabled: !previewing });
  const sites = query.data ?? [];
  const selected = sites.find((s) => s.name === location) ?? null;
  return { query, sites, selected, keep: selected ? { location: selected.name } : {} };
}

export const PreviewNotice = () => (
  <Empty text="Orders are only shown to the client's own users, not in a staff preview." hint="" />
);

/** The content once it has arrived, or what is happening instead. */
export function Loaded<T>({
  query,
  children,
}: {
  query: UseQueryResult<T, Error>;
  children: (data: T) => ReactNode;
}) {
  // Data from before a failed refresh stays on screen, with a warning above it.
  const problem = query.error && (
    <div className="form-error" role="alert">
      <span>{query.error.message}</span>{" "}
      <Button onClick={() => void query.refetch()} disabled={query.isFetching}>
        Try again
      </Button>
    </div>
  );
  if (query.data === undefined)
    return problem || <div className="loading-skeleton" role="status" aria-label="Loading" />;
  return (
    <>
      {problem}
      {children(query.data)}
    </>
  );
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const [label, tone] = ORDER_STATUS[status];
  return (
    <Badge tone={tone}>
      <span className="chip-icon">
        <CircleDot size={12} aria-hidden="true" />
        {label}
      </span>
    </Badge>
  );
}

/** A date or timestamp in Mountain Time, with the time when there is one. */
export const stamp = (at: string) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Denver",
    month: "short",
    day: "numeric",
    ...(at.length <= 10
      ? { year: "numeric" as const }
      : { hour: "numeric" as const, minute: "2-digit" as const }),
  }).format(new Date(at.length <= 10 ? `${at}T19:00:00Z` : at));

export const initials = (name: string) =>
  name
    .split(" ")
    .map((part) => part[0])
    .join("");

export const Updated = ({ at }: { at: string | null }) => (
  <p className="roster-note">
    {at ? `Recruiting data last updated ${stamp(at)}.` : "Recruiting data has not arrived yet."}
  </p>
);
