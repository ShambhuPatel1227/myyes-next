import type { Metadata } from "next";
import { SafetyResources } from "@/components/myyes/other-pages";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Safety Resources",
  description: "Your Employment Solutions staffing workspace.",
});

export default function Page() {
  return <SafetyResources />;
}
