import type { Metadata } from "next";
import { Reports } from "@/components/myyes/other-pages";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Mbr",
  description: "Your Employment Solutions staffing workspace.",
});

export default function Page() {
  return <Reports />;
}
