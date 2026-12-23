import { NextRequest } from "next/server";
import { expect, it } from "vitest";
import { proxy } from "@/proxy";

it.each([
  ["/admin/master?ticket=ord-12", "/admin/orders/ORD-12"],
  ["/admin/master", "/admin/orders"],
  ["/admin/tickets?ticket=Q-1042", "/admin/orders/Q-1042"],
  ["/admin/tickets?q=weld&view=board", "/admin/orders?q=weld&view=board"],
  ["/admin/announcements", "/admin/dashboard"],
  ["/portal", "/portal/dashboard"],
])("%s moves to %s", (from, to) => {
  const res = proxy(new NextRequest(`http://localhost${from}`));
  expect(res.headers.get("location")).toBe(`http://localhost${to}`);
});
