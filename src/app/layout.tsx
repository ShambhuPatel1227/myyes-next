import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMeta } from "@/lib/metadata";
import "../styles.css";
import { nunitoSans, roboto } from "./fonts";
import { Providers } from "./providers";

export const metadata: Metadata = {
  ...pageMeta({
    title: "myYES | Your staffing program",
    description: "Your Employment Solutions client portal and staff console.",
  }),
  authors: [{ name: "Your Employment Solutions" }],
  icons: { icon: "/favicon.png", apple: "/apple-touch-icon.png" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${roboto.variable} ${nunitoSans.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
