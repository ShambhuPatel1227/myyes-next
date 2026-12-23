"use client";

import { useEffect } from "react";
import { useDemo } from "@/components/myyes/context";
import { Dashboard } from "@/components/myyes/dashboard";
import { Shell } from "@/components/myyes/shell";
import { accounts } from "@/domain/myyes";

/** The dashboard at "/", signed in as the first sample client. */
export function DemoHome() {
  const demo = useDemo();
  useEffect(() => {
    if (!demo.client) demo.setClient(accounts[0]!);
    // Only on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Shell>
      <Dashboard />
    </Shell>
  );
}
