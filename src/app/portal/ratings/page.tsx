import type { Metadata } from "next";
import { TalentRatings } from "@/components/myyes/ratings-page";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Talent Ratings",
  description: "Your Employment Solutions staffing workspace.",
});

export default function Page() {
  return <TalentRatings />;
}
