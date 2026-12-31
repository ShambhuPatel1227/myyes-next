import type { Metadata } from "next";
import { FillActivity } from "@/components/myyes/fill-activity-page";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Fill Activity",
  description: "Your Employment Solutions staffing workspace.",
});

export default function Page() {
  return <FillActivity />;
}
