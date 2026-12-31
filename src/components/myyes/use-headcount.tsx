"use client";

import { TriangleAlert } from "lucide-react";
import { rosterAccess } from "@/domain/client-headcount";
import { sessionUser } from "@/domain/myyes";
import { useDemo } from "./context";
import { Empty } from "./primitives";
import { stamp } from "./use-orders";

/** The signed-in person and what they may do with the roster. */
export function useRosterUser() {
  const demo = useDemo();
  const user = sessionUser(demo.client);
  const previewing = demo.preview || demo.operational;
  return { email: user.email, previewing, access: rosterAccess(user, previewing) };
}

export const RosterPreviewNotice = () => (
  <Empty
    text="Associates are only shown to the client's own users, not in a staff preview."
    hint=""
  />
);

/** When the roster was copied, and a warning while newer data cannot be loaded. */
export function RosterFreshness({ at, failed }: { at: string | null; failed: boolean }) {
  return (
    <>
      <p className="roster-note">
        {at ? `Headcount last updated ${stamp(at)} MT.` : "Headcount has not arrived yet."}
      </p>
      {failed && (
        <p className="tracker-notice roster-warning" role="status">
          <TriangleAlert size={16} aria-hidden="true" />
          {at
            ? "The latest update did not finish, so this is the last complete list."
            : "The first update did not finish. It is tried again automatically."}
        </p>
      )}
    </>
  );
}
