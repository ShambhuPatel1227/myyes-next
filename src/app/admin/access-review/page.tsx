import type { Metadata } from "next";
import { AdminAccessReview } from "@/components/myyes/admin-access-review";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES Admin | Access Review",
  description: "Accounts that need an access review.",
});

export default function Page() {
  return <AdminAccessReview />;
}
