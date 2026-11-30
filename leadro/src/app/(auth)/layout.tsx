import type { ReactNode } from "react";
import { Wordmark } from "@/components/ui";
import { LocaleSwitcherForPage } from "../_components/LocaleSwitcherForPage";

/**
 * Signed-out screens: the deep-teal band with the wordmark and a language switcher (§16), the form on a white panel
 * that overlaps the band.
 */
export default async function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <div className="bg-deep pb-24">
        <header className="mx-auto flex h-16 max-w-5xl items-center justify-between px-6">
          <Wordmark tone="light" height={26} />
          <LocaleSwitcherForPage tone="onDark" />
        </header>
      </div>
      <main className="-mt-16 flex flex-1 items-start justify-center px-4 pb-12">
        <div className="w-full max-w-md rounded-panel border border-line bg-surface p-8">{children}</div>
      </main>
    </div>
  );
}
