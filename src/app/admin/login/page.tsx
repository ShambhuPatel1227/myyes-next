import type { Metadata } from "next";
import { Login } from "@/components/myyes/login";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Login",
  description: "Your Employment Solutions staffing workspace.",
});
/** Rendered per request, so the form is in the first response instead of a loading screen. */
export const dynamic = "force-dynamic";

export default function Page() {
  return <Login admin />;
}
