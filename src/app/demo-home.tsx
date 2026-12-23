"use client";

import { useEffect } from "react";
import { useNavigate } from "@/lib/navigation";
import { Opening } from "@/components/myyes/guard";
import { restoreSession } from "@/api/platform";
import { staffFromProfile, clientFromProfile } from "@/domain/roles";
import { portalHome } from "@/domain/access";
import { adminHome } from "@/components/myyes/nav";

export function DemoHome() {
  const navigate = useNavigate();
  useEffect(() => {
    let active = true;
    restoreSession()
      .catch(() => null)
      .then((profile) => {
        if (active)
          navigate({
            to: !profile
              ? "/portal/login"
              : profile.userType === "staff"
                ? adminHome(staffFromProfile(profile))
                : portalHome(clientFromProfile(profile)).path,
            replace: true,
          });
      });
    return () => {
      active = false;
    };
  }, [navigate]);
  return <Opening />;
}
