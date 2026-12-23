import type { Metadata } from "next";
import { OpenOrders } from "@/components/myyes/open-orders";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Orders",
  description: "Your Employment Solutions staffing workspace.",
});

export default function Page() {
  return <OpenOrders />;
}
