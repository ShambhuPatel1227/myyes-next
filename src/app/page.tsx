import type { Metadata } from "next";
import { Suspense } from "react";
import { Opening } from "@/components/myyes/guard";
import { pageMeta } from "@/lib/metadata";
import { DemoHome } from "./demo-home";

export const metadata: Metadata = pageMeta({
  title: "myYES | Dashboard",
  description: "Your staffing program, all in one place. Explore the myYES client portal demo.",
});

export default function Page() {
  return (
    <Suspense fallback={<Opening />}>
      <DemoHome />
    </Suspense>
  );
}
