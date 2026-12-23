import type { Metadata } from "next";
import { NpsSurvey } from "@/components/myyes/other-pages";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Nps",
  description: "Your Employment Solutions staffing workspace.",
});

export default function Page() {
  return <NpsSurvey />;
}
