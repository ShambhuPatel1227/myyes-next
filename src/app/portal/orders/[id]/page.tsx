import type { Metadata } from "next";
import { OrderTracker } from "@/components/myyes/order-tracker";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Order tracker",
  description: "Where an order is, who is scheduled next, and what happened.",
});

type Props = { params: Promise<{ id: string }> };

export default async function Page({ params }: Props) {
  const id = decodeURIComponent((await params).id);
  return <OrderTracker id={id} />;
}
