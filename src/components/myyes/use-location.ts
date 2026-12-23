import { useMemo, useRef } from "react";
import { useNavigate, useOpenHref, useSearch } from "@/lib/navigation";
import { toast } from "sonner";
import { useDemo } from "./context";

/** Portal pages that follow the global location view (inventory: base.html location select). */
export const locationPages = [
  "dashboard",
  "headcount",
  "terms",
  "conversions",
  "orders",
  "ttf",
  "ratings",
  "invoices",
  "wages",
  "mbr",
  "settings",
  "resources",
  "safety-resources",
  "nps",
];

/**
 * The signed-in client user's location view: which sites they may see and which one is
 * selected. `names` is the filter for operational data (null = no filter, all records).
 */
export function useLocationView() {
  const demo = useDemo();
  const search = useSearch();
  const record =
    demo.client && !demo.client.platformRole
      ? demo.db.users.find((u) => u.email === demo.client?.email)
      : undefined;
  const client = demo.db.clients.find((c) => c.name === demo.company);
  const all = demo.db.locations.filter((l) => l.client === client?.id && l.active);
  const mode = demo.client?.sites
    ? "selected"
    : !demo.preview && record && record.scope !== "all"
      ? record.scope
      : ("all" as const);
  const allowed =
    mode === "all"
      ? all
      : mode === "none"
        ? []
        : all.filter((l) =>
            demo.client?.sites
              ? demo.client.sites.includes(l.name)
              : record?.locations?.includes(l.id),
          );
  const selected =
    search.location && allowed.some((l) => l.name === search.location) ? search.location : null;
  const names = selected ? [selected] : mode === "all" ? null : allowed.map((l) => l.name);
  return { record, mode, all, allowed, selected, names };
}

/** The sites the signed-in client user may see at all; null means every site. */
export function useSiteScope() {
  const { mode, allowed } = useLocationView();
  const key = mode === "all" ? null : allowed.map((l) => l.name).join("\n");
  return useMemo(() => (key === null ? null : key.split("\n").filter(Boolean)), [key]);
}

/**
 * Client switching for internal and demo users: the clients they may open, and a guarded switch
 * that lands on the dashboard (dropping ?location=, which belongs to the previous client).
 */
export function useSwitchClient() {
  const demo = useDemo();
  const navigate = useNavigate();
  const openHref = useOpenHref();
  const busy = useRef(false);
  const record =
    demo.client && !demo.client.platformRole
      ? demo.db.users.find((u) => u.email === demo.client?.email)
      : undefined;
  const multi = Boolean(record && record.type !== "external");
  const ids = record && multi ? (record.clients ?? [record.client]) : [];
  const clients = multi ? demo.db.clients.filter((c) => ids.includes(c.id) && c.active) : null;
  const switchTo = (id: string, next?: string | null) => {
    if (busy.current) return;
    busy.current = true;
    const client = clients?.find((c) => c.id === id);
    if (!client) {
      toast.error("Client selection is no longer authorized");
      busy.current = false;
      return;
    }
    demo.setCompany(client.name);
    demo.log("client", "switch_client", client.name);
    if (next) openHref(next);
    else navigate({ to: "/portal/dashboard", search: {} });
    window.setTimeout(() => {
      busy.current = false;
    }, 0);
  };
  return { record, clients, switchTo };
}
