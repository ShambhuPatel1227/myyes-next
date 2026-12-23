import type { Metadata } from "next";
import { NewOrderPage } from "@/components/myyes/order-form";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Submit new order",
  description: "Your Employment Solutions staffing workspace.",
});

export default function Page() {
  return <NewOrderPage />;
}
