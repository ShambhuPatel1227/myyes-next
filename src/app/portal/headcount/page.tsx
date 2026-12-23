import type { Metadata } from "next";
import { Headcount } from "@/components/myyes/core-pages";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Headcount",
  description: "Your Employment Solutions staffing workspace.",
});

export default function Page() {
  return <Headcount />;
}
