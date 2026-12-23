import { Nunito_Sans, Roboto } from "next/font/google";

/** Text font of the YES brand tool kit. */
export const roboto = Roboto({
  subsets: ["latin"],
  weight: ["300", "400", "500", "700"],
  variable: "--font-roboto",
});
/**
 * Stand-in for Avenir, the brand heading font, on devices without it. When YES supplies a licensed
 * Avenir web font, load it here with next/font/local and put it first in --font-heading.
 */
export const nunitoSans = Nunito_Sans({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--font-nunito-sans",
});
