import type { Metadata } from "next";
import { AdminAdoption } from "@/components/myyes/admin-adoption";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES Admin | Portal adoption",
  description: "Which clients use the portal, and what still comes by phone or email.",
});

export default function Page() {
  return <AdminAdoption />;
}
