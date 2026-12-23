import type { Metadata } from "next";
import { ForgotPassword } from "@/components/myyes/login";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES Admin | Forgot password",
  description: "Request a myYES password reset link.",
});
/** Rendered per request, so the form is in the first response instead of a loading screen. */
export const dynamic = "force-dynamic";

export default function Page() {
  return <ForgotPassword admin />;
}
