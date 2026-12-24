"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSignInMotion } from "./motion";
import { Link, useNavigate, useOpenHref, useSearch } from "@/lib/navigation";
import { ArrowLeft, ArrowRight, ArrowUpRight, Eye, EyeOff, Building2, Search } from "lucide-react";
import { portalHome } from "@/domain/access";
import { normalizeEmail, portalNext, staffNext, readPasswords } from "@/domain/auth";
import {
  ApiError,
  passwordRequest,
  restoreSession,
  signInProblem,
  signInWithPassword,
  type Profile,
} from "@/api/platform";
import { clientFromProfile } from "@/domain/roles";
import { adminHome } from "./nav";
import { staffFromProfile } from "@/domain/roles";
import { useDemo } from "./context";
import { Opening } from "./guard";
import { useSwitchClient } from "./use-location";
import { Wordmark } from "./shell";
import { Button, Modal, Badge } from "./primitives";
import { toast } from "sonner";
/** The page someone asked for before signing in, or else their first one. */
const landing = (profile: Profile, next: string | undefined) =>
  profile.userType === "staff"
    ? (staffNext(next) ?? adminHome(staffFromProfile(profile)))
    : (portalNext(next) ?? portalHome(clientFromProfile(profile)).path);

/** Checks for an existing sign-in first, so a signed-in person never sees the form. */
export function Login({ admin = false }: { admin?: boolean }) {
  const demo = useDemo();
  const navigate = useNavigate();
  const search = useSearch();
  /** Null while checking or moving on; then the form, with what went wrong if anything did. */
  const [form, setForm] = useState<{ problem: string } | null>(null);
  const signedIn = admin ? demo.staff : demo.client;
  useEffect(() => {
    // The page can remount while a fresh sign-in moves on; only act if we are still here.
    if (!window.location.pathname.endsWith("/login")) return;
    if (signedIn) {
      navigate({
        to: admin ? adminHome(signedIn) : portalHome(signedIn).path,
        replace: true,
      });
      return;
    }
    let here = true;
    restoreSession(admin ? "superadmin" : "clientadmin")
      .then((profile) => {
        if (!here) return;
        if (profile) navigate({ to: landing(profile, search.next), replace: true });
        else setForm({ problem: "" });
      })
      .catch((error: unknown) => {
        // An ended session only needs the form. Anything else is worth explaining above it.
        const ended = error instanceof ApiError && error.status === 401;
        if (here) setForm({ problem: ended ? "" : signInProblem(error) });
      });
    return () => {
      here = false;
    };
    // only on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return form ? <LoginForm admin={admin} problem={form.problem} /> : <Opening />;
}
function LoginForm({ admin, problem }: { admin: boolean; problem: string }) {
  const demo = useDemo();
  const openHref = useOpenHref();
  const search = useSearch();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [show, setShow] = useState(false);
  const [error, setError] = useState(problem);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState("");
  const pageRef = useRef<HTMLDivElement>(null);
  useSignInMotion(pageRef);
  const submit = async () => {
    if (busy) return;
    if (!normalizeEmail(email) || !password) return setError("Email and password are required.");
    setBusy(true);
    setError("");
    try {
      const profile = await signInWithPassword(
        normalizeEmail(email),
        password,
        admin ? "superadmin" : "clientadmin",
        remember,
      );
      if (admin) demo.setStaff(staffFromProfile(profile));
      else {
        demo.setCompany(profile.company);
        demo.setClient(clientFromProfile(profile));
      }
      openHref(landing(profile, search.next));
    } catch (error) {
      setError(signInProblem(error));
    } finally {
      setBusy(false);
    }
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
                <Link to={admin ? "/admin/forgot-password" : "/portal/forgot-password"}>
                  Forgot password?
                </Link>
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
                  <input
                    type="checkbox"
                    name="remember"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                  />
                  Remember me
                </label>
              </div>
            )}
            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}
            <Button primary type="submit" disabled={busy}>
              Sign in
              <ArrowRight size={17} />
            </Button>
          </form>
          {admin && <p className="login-staff-note">Authorized YES staff only</p>}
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
            : "Contact YES for the current policy."}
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
export function ForgotPassword({ admin = false }: { admin?: boolean }) {
  const [sent, setSent] = useState(false);
  return (
    <AuthCard
      admin={admin}
      title="Reset your password"
      subtitle="Enter your email and we'll send you a reset link"
    >
      {sent && (
        <div className="auth-flash" role="status">
          If an account exists with that email, a reset link has been sent.
        </div>
      )}
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          const email = normalizeEmail(String(new FormData(e.currentTarget).get("email")));
          setSent(false);
          passwordRequest("forgot-password", { email })
            .then(() => setSent(true))
            .catch((e) => toast.error(signInProblem(e)));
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
      <Link to={admin ? "/admin/login" : "/portal/login"} className="auth-back">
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
          minLength={12}
          autoComplete="new-password"
          placeholder={placeholders[0]}
          aria-describedby={help ? "password-help" : undefined}
        />
        {help && (
          <small id="password-help" className="field-help">
            Must be at least 12 characters and at most 72 bytes
          </small>
        )}
      </label>
      <label>
        {labels[1]}
        <input
          name="confirm_password"
          type="password"
          required
          minLength={12}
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
export function ResetPassword({ token, staff = false }: { token: string; staff?: boolean }) {
  const navigate = useNavigate();
  const [error, setError] = useState("");
  return (
    <AuthCard
      admin={staff}
      title="Set new password"
      subtitle="Create a strong password for your account"
    >
      <form
        className="form-grid"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const { password, problem } = readPasswords(e.currentTarget);
          if (problem) return setError(problem);
          passwordRequest("reset-password", { token, password })
            .then(() => {
              toast.success("Password has been reset. Please log in.");
              navigate({ to: staff ? "/admin/login" : "/portal/login" });
            })
            .catch((e) => setError(signInProblem(e)));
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
