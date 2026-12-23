import type { Metadata } from "next";
import { Questions } from "@/components/myyes/questions-page";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Questions",
  description: "Your Employment Solutions staffing workspace.",
});

export default function Page() {
  return <Questions />;
}
