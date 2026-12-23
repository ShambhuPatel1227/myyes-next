import type { Metadata } from "next";
import { Dashboard } from "@/components/myyes/dashboard";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Dashboard",
  description: "Your Employment Solutions staffing workspace.",
});

export default function Page() {
  return <Dashboard />;
}
