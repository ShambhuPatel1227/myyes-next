import { Suspense, type ReactNode } from "react";
import { AreaLayout, Opening } from "@/components/myyes/guard";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<Opening />}>
      <AreaLayout admin>{children}</AreaLayout>
    </Suspense>
  );
}
