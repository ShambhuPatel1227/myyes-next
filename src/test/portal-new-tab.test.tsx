import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, type Profile } from "@/api/platform";
import { Login } from "@/components/myyes/login";
import { ClientPortalLink } from "@/components/myyes/shell";

const push = vi.fn();
const replace = vi.fn();
let query = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace }),
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(query),
}));
vi.mock("@/components/myyes/motion", async (original) => ({
  ...(await original<object>()),
  useSignInMotion: () => undefined,
}));
const demo = {
  staff: null,
  client: null,
  dark: false,
  setStaff: vi.fn(),
  setClient: vi.fn(),
  setCompany: vi.fn(),
};
vi.mock("@/components/myyes/context", () => ({ useDemo: () => demo }));
const restoreSession = vi.hoisted(() => vi.fn());
const signInWithPassword = vi.hoisted(() => vi.fn());
vi.mock("@/api/platform", async (original) => ({
  ...(await original<object>()),
  restoreSession,
  signInWithPassword,
}));

const person = (userType: "client" | "staff"): Profile => ({
  id: 1,
  email: "someone@demo.example",
  firstName: "Some",
  lastName: "One",
  userType,
  role: { id: 1, code: "any", name: "Any" },
  permissions: [],
  capabilities: ["dashboard", "invoices"],
  consoleAdmin: false,
  activeClientId: 7,
  scope: { allSites: true },
  company: "Demo",
});
async function open(area: "portal" | "admin") {
  window.history.replaceState(null, "", `/${area}/login${query}`);
  await act(async () => void render(<Login admin={area === "admin"} />));
}
const form = () => screen.queryByRole("button", { name: /^Sign in/ });

beforeEach(() => {
  vi.clearAllMocks();
  query = "";
  restoreSession.mockResolvedValue(null);
});
afterEach(cleanup);

describe("the console's Client Portal link", () => {
  it("opens the portal sign-in in a new tab and leaves this one alone", () => {
    render(<ClientPortalLink>Client Portal</ClientPortalLink>);
    const link = screen.getByRole("link", { name: "Client Portal (opens in a new tab)" });
    expect(link).toHaveAttribute("href", "/portal/login");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener");
    // jsdom cannot open tabs; what matters is that this tab's router is not used.
    fireEvent.click(link);
    expect(push).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("opening a sign-in page", () => {
  it.each([
    ["portal", "client", "clientadmin"],
    ["admin", "staff", "superadmin"],
  ] as const)("%s sends someone already signed in to their first page", async (area, type, key) => {
    restoreSession.mockResolvedValue(person(type));
    await open(area);
    expect(restoreSession).toHaveBeenCalledExactlyOnceWith(key);
    expect(replace).toHaveBeenCalledExactlyOnceWith(`/${area}/dashboard`);
  });

  it("goes to the page they asked for", async () => {
    query = "?next=%2Fportal%2Finvoices";
    restoreSession.mockResolvedValue(person("client"));
    await open("portal");
    expect(replace).toHaveBeenCalledExactlyOnceWith("/portal/invoices");
  });

  it("shows no form until the check is done, and none at all to a signed-in person", async () => {
    let finish: (p: Profile | null) => void = () => undefined;
    const pending = () => restoreSession.mockReturnValue(new Promise((r) => (finish = r)));
    pending();
    await open("portal");
    expect(form()).toBeNull();
    await act(async () => finish(person("client")));
    expect(form()).toBeNull();
    cleanup();
    pending();
    await open("portal");
    expect(form()).toBeNull();
    await act(async () => finish(null));
    expect(form()).toBeEnabled();
  });

  it.each([
    ["the session has ended", new ApiError(401, "ended"), null],
    ["the service is down", new ApiError(0, "Not responding."), "Not responding."],
  ])("falls back to the form, without moving on, when %s", async (_, error, message) => {
    restoreSession.mockRejectedValue(error);
    await open("admin");
    expect(form()).toBeEnabled();
    expect(screen.queryByRole("alert")?.textContent ?? null).toBe(message);
    expect(restoreSession).toHaveBeenCalledOnce();
    expect(push).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it("signs in from the form", async () => {
    signInWithPassword.mockResolvedValue(person("client"));
    await open("portal");
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "a@b.example" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret" } });
    await act(async () => void fireEvent.click(form()!));
    expect(signInWithPassword).toHaveBeenCalledWith("a@b.example", "secret", "clientadmin", false);
    expect(push).toHaveBeenCalledExactlyOnceWith("/portal/dashboard");
  });
});
