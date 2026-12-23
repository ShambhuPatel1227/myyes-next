import type { Metadata } from "next";
import { PlatformUsers } from "@/components/myyes/platform-users";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES Admin | Staff Access",
  description: "Staff roles, permissions and client assignments.",
});

export default function Page() {
  return <PlatformUsers staff />;
}
