import type { Metadata } from "next";
import { ConversionWatchlist } from "@/components/myyes/conversions";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Conversion Watchlist",
  description: "Your Employment Solutions staffing workspace.",
});

export default function Page() {
  return <ConversionWatchlist />;
}
