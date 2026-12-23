import type { Metadata } from "next";
import { AdminDashboard } from "@/components/myyes/admin-dashboard";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES Admin | Dashboard",
  description: "Portal usage, announcements and client health for YES staff.",
});

export default function Page() {
  return <AdminDashboard />;
}
