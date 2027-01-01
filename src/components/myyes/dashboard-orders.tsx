"use client";

import { useQuery } from "@tanstack/react-query";
import { followedOrdersOptions } from "@/api/dashboard";
import type { PlatformOrder } from "@/domain/client-orders";
import { dateLabel, type User } from "@/domain/myyes";
import { Link } from "@/lib/navigation";
import { FilledBar } from "./order-tracker";
import { Empty } from "./primitives";
import { Loaded, OrderStatusBadge } from "./use-orders";

/** When people start, or the next shift of an order that already runs. */
function startText(o: PlatformOrder, today: string) {
  if (!o.startDate) return "No start date";
  return o.startDate < today
    ? `Started ${dateLabel(o.startDate)}`
    : `Starts ${dateLabel(o.startDate)}`;
}

function Progress({ o }: { o: PlatformOrder }) {
  // Without a job order nobody is recruiting yet, so a bar at zero would mislead.
  if (o.jobNumber === null)
    return (
      <span className="active-stage active-waiting">
        {o.requested} requested<small>No job order yet</small>
      </span>
    );
  return (
    <span>
      <FilledBar o={o} />
      <small className="active-detail">
        {o.open > 0 ? `${o.open} still open` : "All filled"}
        {o.scheduledNextShift > 0 &&
          ` · ${o.scheduledNextShift} expected ${dateLabel(o.nextShiftOn)}`}
      </small>
    </span>
  );
}

/** What each order is waiting on, with a link to its page. */
export function ActiveOrders({
  user,
  siteId,
  ready,
  today,
  keep,
}: {
  user: User;
  siteId: number | undefined;
  ready: boolean;
  today: string;
  keep: { location?: string };
}) {
  const query = useQuery({ ...followedOrdersOptions(user, siteId), enabled: ready });
  const list = query.data;
  return (
    <section className="panel active-orders" aria-label="Active orders">
      <header>
        <h2>Active orders</h2>
        <Link className="text-link" to="/portal/orders" search={keep}>
          {list && list.total > list.items.length ? `View all ${list.total}` : "Open Orders"}
        </Link>
      </header>
      <Loaded query={query}>
        {({ items }) =>
          items.length === 0 ? (
            <Empty text="No active orders." hint="" />
          ) : (
            <ul>
              {items.map((o) => (
                <li key={o.key}>
                  <Link to="/portal/orders/$id" params={{ id: o.key }} search={keep}>
                    <span className="active-title">
                      <strong>{o.title}</strong>
                      <small>
                        {[
                          o.key,
                          // The request number stays useful once the job order has its own.
                          o.jobNumber !== null && o.requestId !== null && `ORD-${o.requestId}`,
                          o.site?.name,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    </span>
                    <OrderStatusBadge status={o.status} />
                    <Progress o={o} />
                    <span className="active-stage">
                      {/* Before the job order, the stage is the step still to come. */}
                      {o.jobNumber === null ? `Next: ${o.stage.toLowerCase()}` : o.stage}
                      <small>{startText(o, today)}</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )
        }
      </Loaded>
    </section>
  );
}
