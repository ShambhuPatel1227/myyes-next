import type { Metadata } from "next";
import { PortalSettings } from "@/components/myyes/other-pages";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Settings",
  description: "Your Employment Solutions staffing workspace.",
});

export default function Page() {
  return <PortalSettings />;
}
