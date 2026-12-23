import type { Metadata } from "next";
import { AdminSafety } from "@/components/myyes/admin-ops";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES Admin | Safety",
  description: "Safety resources, injury reports and claims.",
});

export default function Page() {
  return <AdminSafety />;
}
