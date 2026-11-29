import type { ReactNode } from "react";
import { Heebo, Inter } from "next/font/google";
import "./globals.css";
import { getPageContext } from "./_lib/page-context";

export const metadata = { title: "LEADRO" };

// Fonts are downloaded once at build time and served from our own origin (no request to Google at runtime).
// Inter carries Latin text; Heebo, next in the stack, carries Hebrew (Inter has no Hebrew glyphs).
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const heebo = Heebo({ subsets: ["hebrew"], variable: "--font-heebo", display: "swap" });

/**
 * Root layout: sets `<html lang dir>` from the resolved locale (§16.2, §16.4). Signed in:
 * user -> branch -> company -> en-US. Signed out: `leadro_locale` cookie, then Accept-Language,
 * then en-US. `he-IL` therefore renders `dir="rtl"` on every page, with no per-page code.
 */
export default async function RootLayout({ children }: { children: ReactNode }) {
  const { locale, direction } = await getPageContext();
  return (
    <html lang={locale} dir={direction} className={`${inter.variable} ${heebo.variable}`}>
      <body>{children}</body>
    </html>
  );
}
