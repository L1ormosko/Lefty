import type { ReactNode } from "react";
import Link from "next/link";
import { EmptyState, Wordmark } from "@/components/ui";
import { requireFullSession } from "../_lib/page-context";
import { isFieldWorker } from "../(app)/navigation";
import { BottomNav } from "./_components/BottomNav";

/**
 * The technician's field app (§5.10): mobile-first, no management screens. A slim deep-teal bar with the wordmark on top
 * (pages continue it as their own header band), a bottom bar with three tabs. Only for people who work jobs (an employee
 * record and the right to record their own shift); everyone else is told so plainly.
 */
export default async function TechLayout({ children }: { children: ReactNode }) {
  const { actor, t } = await requireFullSession();
  if (!(await isFieldWorker(actor))) {
    return (
      <main className="mx-auto max-w-md p-6">
        <EmptyState title={t("TECH.NOT_FIELD_TITLE")} description={t("TECH.NOT_FIELD_DESCRIPTION")} action={<Link className="font-semibold text-teal-700 underline" href="/">{t("NAV.TODAY")}</Link>} />
      </main>
    );
  }
  return (
    <div className="min-h-screen bg-canvas">
      <header className="bg-deep">
        <div className="mx-auto flex h-14 max-w-md items-center px-4">
          <a href="/tech" className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun">
            <Wordmark tone="light" height={22} />
          </a>
        </div>
      </header>
      <main id="main-content" className="mx-auto max-w-md px-4 pb-28">
        {children}
      </main>
      <BottomNav label={t("SHELL.MAIN_NAVIGATION")} items={{ home: t("TECH.TAB_TODAY"), jobs: t("TECH.TAB_JOBS"), me: t("TECH.TAB_ME") }} />
    </div>
  );
}
