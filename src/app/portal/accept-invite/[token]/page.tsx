import type { Metadata } from "next";
import { SetPassword } from "@/components/myyes/set-password";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Accept your invitation",
  description: "Choose a password to finish setting up your myYES account.",
  noindex: true,
});

type Props = { params: Promise<{ token: string }> };

export default async function Page({ params }: Props) {
  const token = decodeURIComponent((await params).token);
  return <SetPassword token={token} staff={false} />;
}
