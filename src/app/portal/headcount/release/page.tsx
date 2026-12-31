import type { Metadata } from "next";
import { AssociateReleasePage } from "@/components/myyes/release-form";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Release and replace",
  description: "Release an associate and ask for a replacement.",
});

export default function Page() {
  return <AssociateReleasePage />;
}
