import { useMemo } from "react";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { NOW, workspaceOptions } from "@/api/mock";
import { requisitionsOptions } from "@/api/orders-mock";
import { forClient } from "@/domain/job-orders";
import { asOrders, clientOrders } from "@/domain/portal-orders";
import { useDemo } from "./context";
import { useSiteScope } from "./use-location";

const atSites = <T extends { location: string }>(list: T[], sites: string[] | null) =>
  sites ? list.filter((x) => sites.includes(x.location)) : list;

/**
 * Session data behind the same loading state a live service would have. Job orders and associates
 * live in `db`, so what staff change shows in the client portal at once.
 */
export function useRequisitions() {
  useSuspenseQuery(requisitionsOptions);
  const { db } = useDemo();
  const sites = useSiteScope();
  return useMemo(
    () => (sites ? db.reqs.filter((r) => sites.includes(r.location)) : db.reqs),
    [db.reqs, sites],
  );
}

/** The open client's associates and invoices. */
export function useWorkspace() {
  const sites = useSiteScope();
  const { data } = useSuspenseQuery(workspaceOptions);
  const { db, company } = useDemo();
  return useMemo(
    () => ({ ...data, associates: atSites(forClient(db.associates, company), sites) }),
    [data, db.associates, company, sites],
  );
}
/** The same, without suspending: undefined while it loads (the shell's global search). */
export function useWorkspaceQuery() {
  const sites = useSiteScope();
  const data = useQuery(workspaceOptions).data;
  const { db, company } = useDemo();
  return useMemo(
    () =>
      data && {
        ...data,
        associates: atSites(forClient(db.associates, company), sites),
        orders: asOrders(clientOrders(db.reqs, company, sites, NOW)),
      },
    [data, db.associates, db.reqs, company, sites],
  );
}
