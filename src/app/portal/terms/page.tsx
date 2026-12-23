import type { Metadata } from "next";
import { Terminations } from "@/components/myyes/core-pages";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Terms",
  description: "Your Employment Solutions staffing workspace.",
});

export default function Page() {
  return <Terminations />;
}
