import type { Metadata } from "next";
import { Invoices } from "@/components/myyes/invoices-page";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Invoices",
  description: "Your Employment Solutions staffing workspace.",
});

export default function Page() {
  return <Invoices />;
}
