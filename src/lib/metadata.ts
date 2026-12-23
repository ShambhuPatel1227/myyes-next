import type { Metadata } from "next";

export function pageMeta({
  title,
  description,
  noindex = false,
}: {
  title: string;
  description: string;
  noindex?: boolean;
}): Metadata {
  return {
    title,
    description,
    openGraph: { title, description, type: "website" },
    twitter: { card: "summary" },
    ...(noindex ? { robots: { index: false } } : {}),
  };
}
