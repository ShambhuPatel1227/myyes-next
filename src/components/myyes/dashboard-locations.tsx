"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Building2, MapPin } from "lucide-react";
import { locationsOptions } from "@/api/dashboard";
import type { DashboardLocations, DashboardQuery } from "@/domain/client-dashboard";
import { can, type User } from "@/domain/myyes";
import { Link, useNavigate } from "@/lib/navigation";
import { Loaded } from "./use-orders";

type Numbers = DashboardLocations["total"];
const several = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
/** A closed or failed number is left out here, and a dash in the table. */
const activity = ({ starts, endings, fills }: Numbers) =>
  [
    starts !== null && several(starts, "start"),
    endings !== null && several(endings, "ending"),
    fills !== null && several(fills, "fill"),
  ]
    .filter(Boolean)
    .join(" · ");
const byShift = ({ shifts }: Numbers) =>
  shifts === null ? "—" : shifts.map((s) => `${s.shift}: ${s.count}`).join(", ") || "None";

/** Staffing by location: the total, then a card per site. A card filters the page by its site. */
export function LocationCards({
  user,
  query,
  ready,
  selected,
}: {
  user: User;
  query: Omit<DashboardQuery, "siteId">;
  ready: boolean;
  selected: string | null;
}) {
  const navigate = useNavigate();
  const places = useQuery({ ...locationsOptions(user, query), enabled: ready });
  const choose = (location: string | undefined) =>
    navigate({ to: ".", search: (prev) => ({ ...prev, location }) });
  const card = (name: string, numbers: Numbers, active: boolean, total = false) => (
    <button
      key={total ? "total" : name}
      type="button"
      className={`location-card ${active ? "selected" : ""}`}
      aria-pressed={active}
      onClick={() => choose(total || active ? undefined : name)}
    >
      <span className="site-icon" aria-hidden="true">
        {total ? <Building2 size={19} /> : <MapPin size={19} />}
      </span>
      <div className="site-label">
        <strong>{name}</strong>
        <span>{activity(numbers)}</span>
      </div>
      {numbers.headcount !== null && (
        <div className="site-count">
          <strong>{numbers.headcount}</strong>
          <span>{numbers.headcount === 1 ? "associate" : "associates"}</span>
        </div>
      )}
      {numbers.openOrders !== null && (
        <div className="site-assignment">
          <strong>{numbers.openOrders}</strong>
          <span>{numbers.openOrders === 1 ? "open order" : "open orders"}</span>
        </div>
      )}
      <ArrowUpRight size={17} aria-hidden="true" />
    </button>
  );
  return (
    <>
      <div className="section-label">
        <h2>Staffing by location</h2>
        <span>
          Associates and orders now; starts, endings and fills in the period
          {can(user, "locations") && (
            <>
              {" · "}
              <Link
                to="/portal/locations"
                search={Object.fromEntries(
                  Object.entries(query).filter(([, v]) => v !== undefined),
                )}
                className="text-link"
              >
                Compare locations
              </Link>
            </>
          )}
        </span>
      </div>
      <Loaded query={places}>
        {({ scope, sites, total, unavailable }) => {
          const all = scope === "company" ? "Company total" : "Your locations total";
          const rows: [string, Numbers][] = [
            [all, total],
            ...sites.map((s): [string, Numbers] => [s.name, s]),
          ];
          return (
            <>
              {unavailable.length > 0 && (
                <p className="widget-note" role="status">
                  Some numbers could not be loaded and are shown as “—” in the table.
                </p>
              )}
              <div className="location-cards">
                {card(all, total, selected === null, true)}
                {sites.map((s) => card(s.name, s, selected === s.name))}
              </div>
              <details className="chart-data location-data">
                <summary>View all locations as a table</summary>
                <table>
                  <thead>
                    <tr>
                      {[
                        "Location",
                        "Associates",
                        "By shift",
                        "Open orders",
                        "Starts",
                        "Endings",
                        "Fills",
                      ].map((name) => (
                        <th key={name}>{name}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(([name, n]) => (
                      <tr key={name}>
                        <td>{name}</td>
                        <td>{n.headcount ?? "—"}</td>
                        <td>{byShift(n)}</td>
                        <td>{n.openOrders ?? "—"}</td>
                        <td>{n.starts ?? "—"}</td>
                        <td>{n.endings ?? "—"}</td>
                        <td>{n.fills ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="widget-note">
                  The total counts each associate once.
                  {scope === "company" && " It includes work that is not linked to a location."}
                </p>
              </details>
            </>
          );
        }}
      </Loaded>
    </>
  );
}
