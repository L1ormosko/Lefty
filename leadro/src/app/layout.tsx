import type { ReactNode } from "react";
import { Rubik } from "next/font/google";
import "./globals.css";
import { getPageContext } from "./_lib/page-context";

export const metadata = { title: "leadro" };

// Rubik carries Latin AND Hebrew in one family, so a mixed line ("#57 · מדיח לא מנקז") never switches typeface. It is
// downloaded once at build time and served from our own origin (no request to Google at runtime).
const rubik = Rubik({ subsets: ["latin", "hebrew"], variable: "--font-rubik", display: "swap" });

/**
 * Root layout: sets `<html lang dir>` from the resolved locale (§16.2, §16.4). Signed in:
 * user -> branch -> company -> en-US. Signed out: `leadro_locale` cookie, then Accept-Language,
 * then en-US. `he-IL` therefore renders `dir="rtl"` on every page, with no per-page code.
 * The favicon is `app/icon.svg` (the sun mark of the wordmark).
 */
export default async function RootLayout({ children }: { children: ReactNode }) {
  const { locale, direction } = await getPageContext();
  return (
    <html lang={locale} dir={direction} className={rubik.variable}>
      <body>{children}</body>
    </html>
  );
}
