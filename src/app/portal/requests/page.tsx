import type { Metadata } from "next";
import { Requests } from "@/components/myyes/requests-page";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Requests",
  description: "Your Employment Solutions staffing workspace.",
});

export default function Page() {
  return <Requests />;
}
