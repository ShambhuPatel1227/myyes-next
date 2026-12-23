import type { Metadata } from "next";
import { AdminActivity } from "@/components/myyes/admin-governance";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES Admin | Activity Log",
  description: "Audit entries across the portal and staff console.",
});

export default function Page() {
  return <AdminActivity />;
}
