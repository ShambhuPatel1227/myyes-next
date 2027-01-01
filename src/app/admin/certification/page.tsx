import type { Metadata } from "next";
import { AdminCertification } from "@/components/myyes/admin-certification";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES Admin | Staff Certification Inventory",
  description: "Staff identities, roles and scope for certification.",
});

export default function Page() {
  return <AdminCertification />;
}
