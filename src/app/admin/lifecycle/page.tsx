import type { Metadata } from "next";
import { Lifecycle } from "@/components/myyes/admin-governance";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES Admin | Lifecycle",
  description: "Launch readiness for each client portal.",
});

export default function Page() {
  return <Lifecycle />;
}
