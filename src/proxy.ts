import { NextResponse, type NextRequest } from "next/server";
import { fromTicketSearch } from "@/domain/orders";
import { formatSearch } from "@/lib/search";

/** Where addresses from earlier versions of the portal live now. */
function moved(path: string, query: Record<string, string>): string {
  if (path === "/portal") return "/portal/dashboard";
  if (path === "/admin/master")
    return query["ticket"]
      ? `/admin/orders/${encodeURIComponent(query["ticket"].toUpperCase())}`
      : "/admin/orders";
  if (path === "/admin/tickets") {
    const { order, ...rest } = fromTicketSearch(query);
    return order
      ? `/admin/orders/${encodeURIComponent(order)}`
      : `/admin/orders${formatSearch(rest)}`;
  }
  return "/admin/dashboard";
}

/** Runs before the sign-in check, so a signed-out person still lands on the right record. */
export function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  return NextResponse.redirect(
    new URL(moved(pathname, Object.fromEntries(searchParams)), request.url),
  );
}

export const config = {
  matcher: ["/portal", "/admin", "/admin/master", "/admin/tickets", "/admin/announcements"],
};
