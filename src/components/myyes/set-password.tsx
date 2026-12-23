"use client";

import { useEffect, useState } from "react";
import { useNavigate } from "@/lib/navigation";
import { portalHome } from "@/domain/access";
import { acceptInvite, signInProblem } from "@/api/platform";
import { clientFromProfile, staffFromProfile } from "@/domain/roles";
import { readPasswords } from "@/domain/auth";
import { useDemo } from "./context";
import { AuthCard, PasswordFields, ResetPassword } from "./login";
import { adminHome } from "./nav";
import { Button } from "./primitives";

export function EmailLink({ reset = false }: { reset?: boolean }) {
  const [token, setToken] = useState("");
  const [staff, setStaff] = useState(false);
  useEffect(() => {
    const link = new URLSearchParams(location.hash.slice(1));
    const value = link.get("token");
    if (value) {
      setToken(value);
      setStaff(link.get("area") === "staff");
      history.replaceState(history.state, "", location.pathname);
    }
  }, []);
  return reset ? <ResetPassword token={token} staff={staff} /> : <SetPassword token={token} />;
}

export function SetPassword({ token, staff = false }: { token: string; staff?: boolean }) {
  const demo = useDemo();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <AuthCard admin={staff} title="Welcome to myYES" subtitle="Set your password to get started.">
      <form
        className="form-grid"
        onSubmit={async (e) => {
          e.preventDefault();
          const { password, problem } = readPasswords(e.currentTarget);
          if (problem) return setError(problem);
          if (!token) return setError("Invalid invite link.");
          setBusy(true);
          try {
            const profile = await acceptInvite(token, password);
            if (profile.userType === "staff") {
              const member = staffFromProfile(profile);
              demo.setStaff(member);
              navigate({ to: adminHome(member), replace: true });
              return;
            }
            const user = clientFromProfile(profile);
            demo.setCompany(profile.company);
            demo.setClient(user);
            navigate({ to: portalHome(user).path, replace: true });
          } catch (error) {
            setError(signInProblem(error));
          } finally {
            setBusy(false);
          }
        }}
      >
        <PasswordFields
          labels={["Password", "Confirm password"]}
          placeholders={["Enter password", "Confirm password"]}
        />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <Button primary type="submit" disabled={busy}>
          Accept invite
        </Button>
      </form>
    </AuthCard>
  );
}
