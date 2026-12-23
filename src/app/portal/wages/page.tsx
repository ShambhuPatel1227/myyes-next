import type { Metadata } from "next";
import { MarketAnalysis } from "@/components/myyes/other-pages";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Wages",
  description: "Your Employment Solutions staffing workspace.",
});

export default function Page() {
  return <MarketAnalysis />;
}
