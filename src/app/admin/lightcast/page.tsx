import type { Metadata } from "next";
import { AdminLightcast } from "@/components/myyes/admin-ops";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES Admin | Lightcast",
  description: "Market wage files by region and client mapping.",
});

export default function Page() {
  return <AdminLightcast />;
}
