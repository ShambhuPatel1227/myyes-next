import type { Metadata } from "next";
import { OrdersPage } from "@/components/myyes/admin-orders";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES Admin | Order workspace",
  description: "Every client request, from new orders to questions, in one place.",
});

export default function Page() {
  return <OrdersPage />;
}
