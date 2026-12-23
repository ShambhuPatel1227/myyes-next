import type { Metadata } from "next";
import { DataHealth } from "@/components/myyes/admin-governance";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES Admin | Data Health",
  description: "Data gaps affecting client portals.",
});

export default function Page() {
  return <DataHealth />;
}
