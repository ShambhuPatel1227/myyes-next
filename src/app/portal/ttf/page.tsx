import type { Metadata } from "next";
import { FillActivity } from "@/components/myyes/core-pages";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Ttf",
  description: "Your Employment Solutions staffing workspace.",
});

export default function Page() {
  return <FillActivity />;
}
