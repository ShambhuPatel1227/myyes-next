import type { Metadata } from "next";
import { Terminations } from "@/components/myyes/terms-page";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Terminations",
  description: "Your Employment Solutions staffing workspace.",
});

export default function Page() {
  return <Terminations />;
}
