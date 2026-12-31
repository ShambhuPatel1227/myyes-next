"use client";

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useEffect,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { EndedEvent } from "@/api/platform";
import type { User } from "@/domain/myyes";
import { NOW, seedTickets, type Ticket } from "@/api/mock";
import { seedAdmin, type AdminDb } from "@/api/admin-mock";
import { DarkTheme } from "./theme";
export interface SavedView {
  name: string;
  search: Record<string, unknown>;
}
export interface Subscription {
  id: string;
  report: string;
  cadence: string;
  scope: string;
  recipients: string[];
  paused: boolean;
}
export interface OrderTemplate {
  id: string;
  name: string;
  title: string;
  positions: number;
  shift: string;
  details: string;
  /** Every order field except the site and dates, for templates saved from the order form. */
  fields?: Partial<import("@/domain/order-form").OrderFormFields>;
}
export interface DemoUi {
  density: "comfortable" | "compact";
  views: Record<string, SavedView[]>;
  subs: Subscription[];
  templates: OrderTemplate[];
  /** Times of failed sign-ins from this browser, for the lockout rule. */
  failures: number[];
  /** Orders section: last view per staff email, chosen table columns. */
  ordersView: Record<string, string>;
  orderColumns: string[] | null;
  /** Bell items opened (read) or dismissed in this session, by item key. */
  notesRead: string[];
  notesDismissed: string[];
  /** Saved dashboard layout per portal user email, as the JSON string the save sends. */
  dashboardLayouts: Record<string, string>;
}
const seedUi: DemoUi = {
  density: "comfortable",
  views: {},
  subs: [
    {
      id: "SUB-1",
      report: "Monthly Business Review",
      cadence: "Monthly",
      scope: "Company-wide",
      recipients: ["client-admin@example.test"],
      paused: false,
    },
  ],
  templates: [],
  failures: [],
  ordersView: {},
  orderColumns: null,
  notesRead: [],
  notesDismissed: [],
  dashboardLayouts: {},
};
interface DemoState {
  ui: DemoUi;
  setUi: Dispatch<SetStateAction<DemoUi>>;
  client: User | null;
  staff: User | null;
  setClient: (u: User | null) => void;
  setStaff: (u: User | null) => void;
  /** Clears the person this tab shows and everything loaded for them. No one is signed out. */
  forget: () => void;
  dark: boolean;
  setDark: (v: boolean) => void;
  tickets: Ticket[];
  setTickets: Dispatch<SetStateAction<Ticket[]>>;
  company: string;
  setCompany: (v: string) => void;
  preview: boolean;
  setPreview: (v: boolean) => void;
  /** Staff preview with live actions (super admin only). */
  operational: boolean;
  setOperational: (v: boolean) => void;
  db: AdminDb;
  setDb: Dispatch<SetStateAction<AdminDb>>;
  /** Record an audit entry for the acting user. */
  log: (
    area: "admin" | "client",
    action: string,
    target: string,
    details?: Record<string, unknown>,
    /** Who acted, when the signed-in user is not set yet (sign-in, invite acceptance). */
    actor?: string,
  ) => void;
  /** Add a bell notification for a client or for staff. */
  notify: (
    area: "client" | "staff",
    client: string,
    text: string,
    to: string,
    /** Send it to one person (by name) instead of everyone in scope. */
    person?: string,
  ) => void;
  reset: () => void;
}
const Context = createContext<DemoState | null>(null);
export function DemoProvider({ children }: { children: ReactNode }) {
  const [client, setClient] = useState<User | null>(null);
  const [staffBase, setStaff] = useState<User | null>(null);
  const [dark, setDark] = useState(false);
  const [tickets, setTickets] = useState(seedTickets);
  const [company, setCompany] = useState("");
  const [preview, setPreview] = useState(false);
  const [operational, setOperational] = useState(false);
  const [db, setDb] = useState<AdminDb>(seedAdmin);
  const [ui, setUi] = useState<DemoUi>(seedUi);
  const counter = useRef(0);
  const staff = staffBase;
  const cache = useQueryClient();
  const forget = useCallback(() => {
    setStaff(null);
    setClient(null);
    setCompany("");
    setUi(seedUi);
    setPreview(false);
    setOperational(false);
    cache.removeQueries({ queryKey: ["platform"] });
  }, [cache]);
  // During a preview both are set, and the tab runs on the staff session.
  const shown = staff ? "superadmin" : client ? "clientadmin" : null;
  useEffect(() => {
    const onEnded = (event: Event) => {
      const { area } = (event as EndedEvent).detail;
      if (!area || area === shown) forget();
    };
    window.addEventListener("myyes-ended", onEnded);
    return () => window.removeEventListener("myyes-ended", onEnded);
  }, [forget, shown]);
  const who = (area: "admin" | "client") =>
    (area === "admin" ? staffBase?.name : client?.name) ?? "System";
  return (
    <DarkTheme.Provider value={dark}>
      <Context.Provider
        value={{
          ui,
          setUi,
          client,
          staff,
          setClient,
          setStaff,
          forget,
          dark,
          setDark,
          tickets,
          setTickets,
          company,
          setCompany,
          preview,
          setPreview,
          operational,
          setOperational,
          db,
          setDb,
          log: (area, action, target, details = {}, actor) => {
            counter.current += 1;
            const id = `AU-${600 + counter.current}`;
            const clientId = db.clients.find((c) => c.name === company)?.id;
            setDb((d) => ({
              ...d,
              audit: [
                {
                  id,
                  at: NOW,
                  area,
                  who: actor ?? who(area),
                  action,
                  target,
                  ...(area === "client" && clientId ? { client: clientId } : {}),
                  details,
                  ip: "198.51.100.7",
                },
                ...d.audit,
              ],
            }));
          },
          notify: (area, clientName, text, to, person) => {
            counter.current += 1;
            const id = `N-${counter.current}`;
            setDb((d) => ({
              ...d,
              notices: [
                { id, area, client: clientName, text, to, at: NOW, ...(person ? { person } : {}) },
                ...d.notices,
              ],
            }));
          },
          reset: () => {
            if (preview || operational) setClient(null);
            setTickets(seedTickets);
            setDb(seedAdmin);
            setPreview(false);
            setOperational(false);
            setUi((u) => ({ ...seedUi, failures: u.failures, density: u.density }));
          },
        }}
      >
        {children}
      </Context.Provider>
    </DarkTheme.Provider>
  );
}
export function useDemo() {
  const value = useContext(Context);
  if (!value) throw new Error("Demo provider required");
  return value;
}
