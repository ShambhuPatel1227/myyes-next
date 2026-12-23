import type { Metadata } from "next";
import { AdminClients } from "@/components/myyes/admin-clients";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES Admin | Clients",
  description: "Deploy, configure and preview client portals.",
});

export default function Page() {
  return <AdminClients />;
}
