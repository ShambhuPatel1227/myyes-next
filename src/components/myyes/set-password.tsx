"use client";

import { useEffect, useState } from "react";
import { Link, useNavigate } from "@/lib/navigation";
import { toast } from "sonner";
import { portalHome } from "@/domain/access";
import { NOW } from "@/api/mock";
import { readPasswords, tokenExpired, without } from "@/domain/auth";
import { useDemo } from "./context";
import { AuthCard, PasswordFields } from "./login";
import { Button } from "./primitives";

/** Accept a portal invite or set up a staff password from an emailed link. */
export function SetPassword({ token, staff }: { token: string; staff: boolean }) {
  return staff ? <StaffSetup token={token} /> : <AcceptInvite token={token} />;
}

function AcceptInvite({ token }: { token: string }) {
  const demo = useDemo();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const user = demo.db.users.find((u) => u.token === token && u.status === "Pending");
  const expired = Boolean(user && tokenExpired(user.tokenExpires, NOW));
  useEffect(() => {
    if (user && !expired) return;
    toast.error(
      expired
        ? "This invite link has expired. Please request a new one."
        : "Invalid or expired invite link.",
    );
    navigate({ to: "/portal/login", replace: true });
    // check once per link
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);
  if (!user || expired) return <AuthCard title="Welcome to myYES">Checking your link…</AuthCard>;
  return (
    <AuthCard
      title="Welcome to myYES"
      subtitle={`Hi ${user.first || user.email}! Set your password to get started.`}
    >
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
                ? {
                    ...without(u, "token", "tokenExpires"),
                    password,
                    status: "Active",
                    lastLogin: NOW,
                    sessions: u.sessions + 1,
                  }
                : u,
            ),
          }));
          const name = `${user.first} ${user.last}`.trim();
          demo.log("client", "invite_accepted", user.email, {}, name);
          // Signed in straight away, as in the original portal.
          demo.setClient({
            email: user.email,
            name,
            role: user.role,
            area: "portal",
            ...(user.pages ? { pages: user.pages } : {}),
            ...(user.job ? { job: user.job } : {}),
          });
          const company = demo.db.clients.find((c) => c.id === user.client)?.name;
          if (company) demo.setCompany(company);
          toast.success("Welcome! Your account has been set up.");
          navigate({
            to: portalHome({
              role: user.role,
              name,
              email: user.email,
              area: "portal",
              ...(user.pages ? { pages: user.pages } : {}),
              ...(user.job ? { job: user.job } : {}),
            }).path,
          });
        }}
      >
        <PasswordFields
          labels={["Password", "Confirm password"]}
          placeholders={["Create a password", "Confirm your password"]}
        />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <Button primary type="submit">
          Create account
        </Button>
      </form>
    </AuthCard>
  );
}

function StaffSetup({ token }: { token: string }) {
  const demo = useDemo();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const profile = demo.db.staff.find((s) => s.token === token && s.active);
  const valid = Boolean(profile && !tokenExpired(profile.tokenExpires, NOW));
  return (
    <AuthCard admin title="Set your password" subtitle="myYES admin console">
      {!profile || !valid ? (
        <>
          <p className="form-error" role="alert">
            This link has expired. Contact your administrator for a new invite.
          </p>
          <Link to="/admin/login" className="action">
            Go to sign in
          </Link>
        </>
      ) : (
        <form
          className="form-grid"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const { password, problem } = readPasswords(e.currentTarget);
            if (problem) return setError(problem);
            demo.setDb((d) => ({
              ...d,
              staff: d.staff.map((s) =>
                s.id === profile.id ? { ...without(s, "token", "tokenExpires"), password } : s,
              ),
            }));
            demo.log("admin", "password_setup", profile.email, {}, profile.name);
            toast.success("Password set successfully. Please log in.");
            navigate({ to: "/admin/login" });
          }}
        >
          <div className="auth-identity">
            <span>Signing in as</span>
            <strong>{profile.name}</strong>
            <small>{profile.email}</small>
          </div>
          <PasswordFields
            help={false}
            labels={["New password", "Confirm password"]}
            placeholders={["At least 8 characters", "Retype password"]}
          />
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <Button primary type="submit">
            Set password
          </Button>
          <p className="field-help">This link expires 7 days after it was issued.</p>
        </form>
      )}
    </AuthCard>
  );
}
