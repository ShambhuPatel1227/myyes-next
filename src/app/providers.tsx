"use client";

import { Suspense, useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DemoProvider } from "@/components/myyes/context";
import { useDark } from "@/components/myyes/theme";
import { Toaster } from "@/components/ui/sonner";
import { NavigationSync } from "@/lib/navigation";

export function Providers({ children }: { children: ReactNode }) {
  // One client per request on the server, one per tab in the browser.
  const [queryClient] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={queryClient}>
      <DemoProvider>
        <Suspense>
          <NavigationSync />
        </Suspense>
        {children}
        <Notices />
      </DemoProvider>
    </QueryClientProvider>
  );
}

const Notices = () => (
  <Toaster richColors position="bottom-right" theme={useDark() ? "dark" : "light"} />
);
