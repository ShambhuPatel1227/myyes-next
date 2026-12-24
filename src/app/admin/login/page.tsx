import type { Metadata } from "next";
import { Login } from "@/components/myyes/login";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES | Login",
  description: "Your Employment Solutions staffing workspace.",
});
export default function Page() {
  return <Login admin />;
}
