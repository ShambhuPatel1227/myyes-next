import type { Metadata } from "next";
import { NewRequestPage } from "@/components/myyes/requests-new";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | New request",
  description: "Your Employment Solutions staffing workspace.",
});

export default function Page() {
  return <NewRequestPage />;
}
