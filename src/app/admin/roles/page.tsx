import type { Metadata } from "next";
import { AdminRoles } from "@/components/myyes/admin-roles";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES Admin | Roles & Permissions",
  description: "Roles and the modules and features each one can use.",
});

export default function Page() {
  return <AdminRoles />;
}
