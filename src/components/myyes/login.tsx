"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSignInMotion } from "./motion";
import { Link, useNavigate, useOpenHref, useSearch } from "@/lib/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Eye,
  EyeOff,
  Users,
  Building2,
  ChevronDown,
  ShieldCheck,
  Search,
} from "lucide-react";
import { portalHome } from "@/domain/access";
import { accounts } from "@/domain/myyes";
import { lockout } from "@/domain/features";
import { NOW } from "@/api/mock";
import {
  addHours,
  DEMO_PASSWORD,
  normalizeEmail,
  portalNext,
  portalSignIn,
  readPasswords,
  RESET_HOURS,
  staffNext,
  staffSignIn,
  tokenExpired,
  without,
} from "@/domain/auth";
import { useDemo } from "./context";
import { useSwitchClient } from "./use-location";
import { Wordmark } from "./shell";
import { Button, Modal, Badge } from "./primitives";
import { toast } from "sonner";
export function Login({ admin = false }: { admin?: boolean }) {
  const demo = useDemo();
  const navigate = useNavigate();
  const openHref = useOpenHref();
  const search = useSearch();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const pageRef = useRef<HTMLDivElement>(null);
  useSignInMotion(pageRef);
  const signedIn = admin ? demo.staff : demo.client;
  useEffect(() => {
    // A signed-in person who opens the sign-in page goes straight to their workspace.
    // The page can remount while a fresh sign-in moves on; only act if we are still here.
    if (!signedIn || !window.location.pathname.endsWith("/login")) return;
    navigate({
      to: admin
        ? signedIn.role === "ticket_viewer"
          ? "/admin/orders"
          : "/admin/dashboard"
        : portalHome(signedIn).path,
      replace: true,
    });
    // only on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const fail = (message: string, recent: number[], who: string) => {
    const failures = [...recent, Date.now()];
    demo.setUi((u) => ({ ...u, failures }));
    demo.log(admin ? "admin" : "client", "login_failed", who, {}, who || "Unknown");
    setError(
      failures.length >= 5
        ? admin
          ? "Too many login attempts. Please try again in a few minutes."
          : "Too many login attempts. Please try again in 15 minutes."
        : message,
    );
  };
  const jobOf = (who: string) => demo.db.users.find((u) => u.email === who)?.job;
  const samples = accounts
    .map((a, i) => ({ ...a, main: i < 6 }))
    .filter((a) => a.area === (admin ? "admin" : "portal"));
  const sample = (a: (typeof samples)[number]) => (
    <div key={a.email}>
      <span>
        <strong>{a.name}</strong>
        <small>{a.email}</small>
        <small>{jobOf(a.email) ?? a.role.replaceAll("_", " ")}</small>
      </span>
      <button
        type="button"
        onClick={() => {
          setEmail(a.email);
          setPassword(DEMO_PASSWORD);
          setError("");
        }}
      >
        Fill
        <ArrowUpRight size={13} />
      </button>
    </div>
  );
  const submit = () => {
    setError("");
    const lock = lockout(demo.ui.failures, Date.now());
    if (lock.locked) {
      setError(
        admin
          ? "Too many login attempts. Please try again in a few minutes."
          : "Too many login attempts. Please try again in 15 minutes.",
      );
      return;
    }
    const who = normalizeEmail(email);
    if (admin) {
      const result = staffSignIn({ email, password }, demo.db.staff);
      if (!result.ok) {
        if (result.error.startsWith("Email and password")) return setError(result.error);
        return fail(result.error, lock.recent, who);
      }
      demo.setStaff(result.user);
      demo.log("admin", "admin_login", result.user.email, {}, result.user.name);
      const hash = typeof window === "undefined" ? "" : window.location.hash.slice(1);
      const next = staffNext(search.next, hash);
      if (next) return openHref(next);
      return navigate({
        to: result.user.role === "ticket_viewer" ? "/admin/orders" : "/admin/dashboard",
      });
    }
    const result = portalSignIn({ email, password }, demo.db);
    if (!result.ok) {
      if (result.error.startsWith("Email and password")) return setError(result.error);
      if (result.error.startsWith("Invalid")) return fail(result.error, lock.recent, who);
      return setError(result.error);
    }
    if (result.forceReset) {
      const token = `reset-${result.record.id.toLowerCase()}-${Date.now().toString(36)}`;
      demo.setDb((d) => ({
        ...d,
        users: d.users.map((u) =>
          u.id === result.record.id
            ? { ...u, resetToken: token, resetExpires: addHours(NOW, RESET_HOURS) }
            : u,
        ),
      }));
      toast.info("Your administrator requires you to reset your password.");
      return navigate({ to: "/portal/reset-password/$token", params: { token } });
    }
    demo.setClient(result.user);
    demo.log("client", "login", result.user.email, {}, result.user.name);
    if (result.clients.length > 1)
      return navigate({
        to: "/portal/select-client",
        search: search.next ? { next: search.next } : {},
      });
    const clientName = demo.db.clients.find((c) => c.id === result.clients[0])?.name;
    if (clientName) demo.setCompany(clientName);
    const next = portalNext(search.next);
    if (next) return openHref(next);
    return navigate({ to: portalHome(result.user).path });
  };
  return (
    <div className={`login-page myyes ${demo.dark ? "dark" : ""}`} ref={pageRef}>
      <div className="login-marketing">
        <img
          className="login-photo"
          src="/images/sign-in-warehouse-960.jpg"
          srcSet="/images/sign-in-warehouse-500.jpg 500w, /images/sign-in-warehouse-960.jpg 960w"
          sizes="(max-width: 900px) 100vw, 50vw"
          width={960}
          height={750}
          alt=""
          fetchPriority="high"
          decoding="async"
        />
        <Wordmark admin={admin} />
        <div className="login-copy" data-enter>
          <span className="eyebrow">Your Employment Solutions</span>
          <h1 data-split>
            {admin ? (
              <>
                A clear view.
                <br />A connected team.
              </>
            ) : (
              <>
                Your workforce.
                <br />
                Your data.
                <br />
                <em>Your way.</em>
              </>
            )}
          </h1>
          <p>
            {admin
              ? "The workspace for the people behind every YES staffing program."
              : "Your staffing program, all in one place. Make informed decisions with the people and insights you need."}
          </p>
        </div>
        <ol className="login-steps" data-enter>
          {(admin
            ? [
                ["Every client portal", "Usage, health and access in one place."],
                ["Orders and tickets", "Intake, lifecycle stages and client replies."],
                ["Governance", "Access reviews, certifications and the audit trail."],
              ]
            : [
                ["See your workforce", "Headcount, starts and endings by location."],
                ["Track every order", "From request to filled, with replies in one thread."],
                ["Review and act", "Invoices, ratings, NPS and monthly reports."],
              ]
          ).map(([title, text], i) => (
            <li key={title}>
              <b>{String(i + 1).padStart(2, "0")}</b>
              <strong>{title}</strong>
              <span>{text}</span>
            </li>
          ))}
        </ol>
        <small className="login-demo-note">
          Fictional sample data. Not connected to Avionté. Photo: “Modern warehouse with pallet rack
          storage system” by Axisadman, CC BY-SA 3.0, via Wikimedia Commons.
        </small>
      </div>
      <div className="login-form-side">
        <div className="login-top-link">
          {admin ? "Looking for your client portal?" : "Part of the YES team?"}
          <Link to={admin ? "/portal/login" : "/admin/login"}>
            {admin ? "Client sign in" : "Staff sign in"}
            <ArrowUpRight size={14} />
          </Link>
        </div>
        <div className="login-form-wrap">
          <div className="login-phone-brand">
            <Wordmark admin={admin} />
          </div>
          <span className="eyebrow">{admin ? "Staff sign in" : "Client sign in"}</span>
          <h2>{admin ? "YES Master Admin" : "Welcome back"}</h2>
          <p>{admin ? "Client portal management system" : "Sign in to access your portal"}</p>
          <form
            className="form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <label>
              Email address
              <input
                name="email"
                type="email"
                required
                autoComplete={admin ? "username" : "email"}
                placeholder={admin ? "name@example.test" : "name@company.com"}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <div className="login-password">
              <div className="login-label-row">
                <label htmlFor={admin ? "admin-password" : "portal-password"}>
                  {admin ? "Admin password" : "Password"}
                </label>
                {!admin && <Link to="/portal/forgot-password">Forgot password?</Link>}
              </div>
              <div className="password-field">
                <input
                  id={admin ? "admin-password" : "portal-password"}
                  name="password"
                  type={show ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  placeholder={admin ? "Enter admin password" : "Enter your password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  aria-label={show ? "Hide password" : "Show password"}
                  onClick={() => setShow(!show)}
                >
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            {!admin && (
              <div className="login-remember">
                <label>
                  <input type="checkbox" name="remember" />
                  Remember me
                </label>
              </div>
            )}
            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}
            <Button primary type="submit">
              Sign in
              <ArrowRight size={17} />
            </Button>
          </form>
          {admin && <p className="login-staff-note">Authorized YES staff only</p>}
          <details className="demo-accounts" open>
            <summary>
              <Users size={16} />
              Demo accounts
              <ChevronDown size={15} />
            </summary>
            <p>
              Explore with a sample account. Password: <strong>{DEMO_PASSWORD}</strong>
            </p>
            {samples.filter((a) => !a.group && a.main).map(sample)}
            {samples.some((a) => a.group) && (
              <>
                <p className="demo-group">Future Comp · Valley Branch</p>
                {samples.filter((a) => a.group).map(sample)}
              </>
            )}
            {samples.some((a) => !a.group && !a.main) && (
              <details>
                <summary>More sample users</summary>
                {samples.filter((a) => !a.group && !a.main).map(sample)}
              </details>
            )}
          </details>
          <p className="auth-demo-note">
            <ShieldCheck size={14} />
            Demo access only. Changes last for this browser session.
          </p>
        </div>
        <div className="login-footer">
          {["Privacy Policy", "Terms of Service", "Support"].map((s) => (
            <button key={s} onClick={() => setInfo(s)}>
              {s}
            </button>
          ))}
          <span>© 2026 Your Employment Solutions</span>
        </div>
      </div>
      <Modal title={info} open={Boolean(info)} onClose={() => setInfo("")}>
        <p>
          {info === "Support"
            ? "Your YES account manager can help with staffing and portal questions."
            : "This fictional demonstration does not collect or send your information. Official policy content has not yet been supplied."}
        </p>
      </Modal>
    </div>
  );
}
/** Small centred page for the account links (forgot, reset, invite, staff setup). */
export function AuthCard({
  admin = false,
  title,
  subtitle,
  children,
}: {
  admin?: boolean;
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
}) {
  const demo = useDemo();
  return (
    <div className={`select-client-page auth-card-page myyes ${demo.dark ? "dark" : ""}`}>
      <Wordmark admin={admin} />
      <h1>{title}</h1>
      {subtitle && <p>{subtitle}</p>}
      <div className="auth-card">{children}</div>
    </div>
  );
}
export function ForgotPassword() {
  const demo = useDemo();
  const [sent, setSent] = useState<{ token: string | null } | null>(null);
  return (
    <AuthCard
      title="Reset your password"
      subtitle="Enter your email and we'll send you a reset link"
    >
      {sent && (
        <div className="auth-flash" role="status">
          If an account exists with that email, a reset link has been sent.
        </div>
      )}
      {sent?.token && (
        <p className="auth-demo-link">
          Demo only: no email is sent.{" "}
          <Link to="/portal/reset-password/$token" params={{ token: sent.token }}>
            Open the reset link
          </Link>
        </p>
      )}
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          const email = normalizeEmail(String(new FormData(e.currentTarget).get("email")));
          const match = demo.db.users.find((u) => u.email === email && u.status === "Active");
          if (!match) return setSent({ token: null });
          const token = `reset-${match.id.toLowerCase()}-${Date.now().toString(36)}`;
          demo.setDb((d) => ({
            ...d,
            users: d.users.map((u) =>
              u.id === match.id
                ? { ...u, resetToken: token, resetExpires: addHours(NOW, RESET_HOURS) }
                : u,
            ),
          }));
          demo.log("client", "password_reset_requested", match.email, {}, match.email);
          setSent({ token });
        }}
      >
        <label>
          Email address
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="name@company.com"
          />
        </label>
        <Button primary type="submit">
          Send reset link
        </Button>
      </form>
      <Link to="/portal/login" className="auth-back">
        <ArrowLeft size={15} />
        Back to sign in
      </Link>
    </AuthCard>
  );
}
/** Shared password pair: label, placeholder, minimum length, help text and errors. */
export function PasswordFields({
  labels,
  placeholders,
  help = true,
}: {
  labels: [string, string];
  placeholders: [string, string];
  help?: boolean;
}) {
  return (
    <>
      <label>
        {labels[0]}
        <input
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          placeholder={placeholders[0]}
          aria-describedby={help ? "password-help" : undefined}
        />
        {help && (
          <small id="password-help" className="field-help">
            Must be at least 8 characters
          </small>
        )}
      </label>
      <label>
        {labels[1]}
        <input
          name="confirm_password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          placeholder={placeholders[1]}
        />
      </label>
    </>
  );
}
export function SelectClient() {
  const demo = useDemo();
  const navigate = useNavigate();
  const search = useSearch();
  const { record, clients, switchTo } = useSwitchClient();
  const [query, setQuery] = useState("");
  const open = Boolean(clients && clients.length > 1 && !demo.preview && !demo.operational);
  useEffect(() => {
    // Only multi-client internal and demo users pick a client; everyone else goes on.
    if (demo.client && !open) navigate({ to: portalHome(demo.client).path, replace: true });
  }, [demo.client, open, navigate]);
  if (!open || !clients) return null;
  const shown = clients.filter((c) => c.name.toLowerCase().includes(query.trim().toLowerCase()));
  const resume = portalNext(search.next);
  return (
    <div className={`select-client-page myyes ${demo.dark ? "dark" : ""}`}>
      <Wordmark />
      <Badge tone="green">{record?.type === "demo" ? "Sales Demo" : "Staff Access"}</Badge>
      <h1>Select a client portal</h1>
      <p>Choose a client to view their portal dashboard</p>
      {clients.length > 8 && (
        <label className="search-field client-search">
          <Search size={17} />
          <input
            aria-label="Search clients"
            placeholder="Search clients..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      )}
      <div className="client-selection">
        {shown.map((c) => (
          <button
            className="client-select-card"
            key={c.id}
            onClick={() => switchTo(c.id, resume?.startsWith("/portal/requests") ? resume : null)}
          >
            <Building2 size={29} />
            <h2>{c.name}</h2>
            <p>{c.region || "No region assigned"}</p>
            <span>
              Open portal
              <ArrowRight size={16} />
            </span>
          </button>
        ))}
      </div>
      {shown.length === 0 && <p className="empty-state">No clients match your search.</p>}
    </div>
  );
}
export function ResetPassword({ token }: { token: string }) {
  const demo = useDemo();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const user = demo.db.users.find((u) => u.resetToken === token && u.status === "Active");
  const expired = Boolean(user && tokenExpired(user.resetExpires, NOW));
  useEffect(() => {
    if (user && !expired) return;
    if (expired) {
      toast.error("This reset link has expired. Please request a new one.");
      navigate({ to: "/portal/forgot-password", replace: true });
    } else {
      toast.error("Invalid or expired reset link.");
      navigate({ to: "/portal/login", replace: true });
    }
    // check once per link
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);
  if (!user || expired) return <AuthCard title="Set new password">Checking your link…</AuthCard>;
  return (
    <AuthCard title="Set new password" subtitle="Create a strong password for your account">
      <form
        className="form-grid"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const { password, problem } = readPasswords(e.currentTarget);
          if (problem) return setError(problem);
          demo.setDb((d) => ({
            ...d,
            users: d.users.map((u) =>
              u.id === user.id
                ? { ...without(u, "resetToken", "resetExpires", "forceReset"), password }
                : u,
            ),
          }));
          demo.log("client", "password_reset", user.email, {}, user.email);
          toast.success("Password has been reset. Please log in.");
          navigate({ to: "/portal/login" });
        }}
      >
        <PasswordFields
          labels={["New password", "Confirm new password"]}
          placeholders={["Enter new password", "Confirm new password"]}
        />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <Button primary type="submit">
          Reset password
        </Button>
      </form>
    </AuthCard>
  );
}
