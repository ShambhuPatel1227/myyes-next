import type { Metadata } from "next";
import { StaffRequestPage } from "@/components/myyes/staff-request-detail";
import { requestKey } from "@/domain/request-contract";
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
  return <StaffRequestPage id={requestKey(id) ?? id} />;
}
