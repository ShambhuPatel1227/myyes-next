import type { Metadata } from "next";
import { PlatformUsers } from "@/components/myyes/platform-users";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES Admin | Users",
  description: "Invite and manage client portal users.",
});

export default function Page() {
  return <PlatformUsers />;
}
