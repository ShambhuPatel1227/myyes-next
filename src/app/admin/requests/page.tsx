import type { Metadata } from "next";
import { StaffRequestsPage } from "@/components/myyes/staff-requests";
import { pageMeta } from "@/lib/metadata";

export const metadata: Metadata = pageMeta({
  title: "myYES Admin | Requests & Questions",
  description: "Client questions, associate requests and named workers, with an owner for each.",
});

export default function Page() {
  return <StaffRequestsPage />;
}
