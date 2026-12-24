import type { Metadata } from "next";
import { ClientJobSettings } from "@/components/myyes/client-job-settings";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES Admin | Client job settings",
  description: "Avionté IDs and defaults that fill in each client's job orders.",
});

export default function Page() {
  return <ClientJobSettings />;
}
