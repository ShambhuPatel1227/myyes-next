import type { Metadata } from "next";
import { AdminAssignments } from "@/components/myyes/admin-assignments";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES Admin | Assignments",
  description: "Which YES staff look after which client.",
});

export default function Page() {
  return <AdminAssignments />;
}
