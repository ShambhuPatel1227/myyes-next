"use client";

import { Link } from "@/lib/navigation";
import { ArrowLeft, MapPinOff } from "lucide-react";
import { portalHome } from "@/domain/access";
import { sessionUser } from "@/domain/myyes";
import { useDemo } from "./context";
import { useLocationView } from "./use-location";

/** Shown instead of a page or record outside the person's role or sites. */
export function AccessDenied({ kind }: { kind: "location" | "page" }) {
  const demo = useDemo();
  const view = useLocationView();
  const user = sessionUser(demo.client);
  const features = demo.db.clients.find((c) => c.name === demo.company)?.features ?? null;
  const home = portalHome(user, features);
  return (
    <section className="access-denied" aria-labelledby="access-denied-title">
      <MapPinOff size={26} aria-hidden="true" />
      <h1 id="access-denied-title">You don't have access to this {kind}.</h1>
      <p>
        {kind === "location"
          ? "It belongs to a site that is not part of your account."
          : "This page is not part of your role."}{" "}
        If you need it, ask your HR Director or company administrator.
      </p>
      <dl>
        <div>
          <dt>Signed in as</dt>
          <dd>
            {user.name}
            <small>{user.email}</small>
          </dd>
        </div>
        <div>
          <dt>Role</dt>
          <dd>{user.roleName ?? user.job ?? (user.role === "admin" ? "Admin" : "Viewer")}</dd>
        </div>
        <div>
          <dt>Your sites</dt>
          <dd>
            {view.mode === "all"
              ? "All sites"
              : view.allowed.map((l) => l.name).join(", ") || "None yet"}
          </dd>
        </div>
      </dl>
      <Link className="action action-primary" to={home.path} search={{}}>
        <ArrowLeft size={15} />
        {home.key === "dashboard" ? "Back to my dashboard" : "Back to Invoices"}
      </Link>
    </section>
  );
}
