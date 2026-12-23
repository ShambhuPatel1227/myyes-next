import type { Metadata } from "next";
import { AssignmentCleanup } from "@/components/myyes/admin-governance";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES Admin | Assignments",
  description: "Staff-to-client assignments that need cleanup.",
});

export default function Page() {
  return <AssignmentCleanup />;
}
