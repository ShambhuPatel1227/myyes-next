import type { Metadata } from "next";
import { ResetPassword } from "@/components/myyes/login";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Reset password",
  description: "Reset your myYES demo password.",
});

type Props = { params: Promise<{ token: string }> };

export default async function Page({ params }: Props) {
  const token = decodeURIComponent((await params).token);
  return <ResetPassword token={token} />;
}
