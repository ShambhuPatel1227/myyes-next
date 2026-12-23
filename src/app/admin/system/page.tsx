import type { Metadata } from "next";
import { AdminSystem } from "@/components/myyes/admin-ops";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES Admin | System",
  description: "Service status, preview leases and the audit pack.",
});

export default function Page() {
  return <AdminSystem />;
}
