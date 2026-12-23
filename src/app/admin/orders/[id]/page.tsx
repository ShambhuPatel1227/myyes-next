import type { Metadata } from "next";
import { OrderPage } from "@/components/myyes/admin-orders";
import { pageMeta } from "@/lib/metadata";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = decodeURIComponent((await params).id);
  return pageMeta({
    title: `myYES Admin | ${id}`,
    description: "Client request, conversation and next steps.",
    noindex: true,
  });
}

export default async function Page({ params }: Props) {
  const id = decodeURIComponent((await params).id);
  return <OrderPage id={id} />;
}
