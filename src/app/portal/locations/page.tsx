import type { Metadata } from "next";
import { LocationComparison } from "@/components/myyes/location-comparison";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Location Comparison",
  description: "Compare headcount, turnover, orders and fill rate across your sites.",
});

export default function Page() {
  return <LocationComparison />;
}
