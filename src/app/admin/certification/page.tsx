import type { Metadata } from "next";
import { StaffCertification } from "@/components/myyes/admin-governance";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES Admin | Staff Certification Inventory",
  description: "Staff identities, roles and scope for certification.",
});

export default function Page() {
  return <StaffCertification />;
}
