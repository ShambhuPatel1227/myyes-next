import type { Metadata } from "next";
import { AccessReview } from "@/components/myyes/admin-governance";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES Admin | Access Review",
  description: "Accounts that need an access review.",
});

export default function Page() {
  return <AccessReview />;
}
