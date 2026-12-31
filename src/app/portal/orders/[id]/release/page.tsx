import type { Metadata } from "next";
import { OrderReleasePage } from "@/components/myyes/release-form";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Release and replace",
  description: "Release associates from an order and ask for replacements.",
});

type Props = { params: Promise<{ id: string }> };

export default async function Page({ params }: Props) {
  const id = decodeURIComponent((await params).id);
  return <OrderReleasePage id={id} />;
}
