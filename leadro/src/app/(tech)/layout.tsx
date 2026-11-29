import type { ReactNode } from "react";
import Link from "next/link";
import { EmptyState } from "@/components/ui";
import { requireFullSession } from "../_lib/page-context";
import { isFieldWorker } from "../(app)/navigation";
import { BottomNav } from "./_components/BottomNav";

/**
 * The technician's field app (§5.10): mobile-first, no management screens, a bottom bar with three tabs. Only for people
 * who work jobs (an employee record and the right to record their own shift); everyone else is told so plainly.
 */
export default async function TechLayout({ children }: { children: ReactNode }) {
  const { actor, t } = await requireFullSession();
  if (!(await isFieldWorker(actor))) {
    return (
      <main className="mx-auto max-w-md p-6">
        <EmptyState title={t("TECH.NOT_FIELD_TITLE")} description={t("TECH.NOT_FIELD_DESCRIPTION")} action={<Link className="text-brand-700 underline" href="/">{t("NAV.HOME")}</Link>} />
      </main>
    );
  }
  return (
    <div className="min-h-screen bg-canvas">
      <main id="main-content" className="mx-auto max-w-md px-4 pb-28 pt-5">
        {children}
      </main>
      <BottomNav label={t("SHELL.MAIN_NAVIGATION")} items={{ home: t("TECH.TAB_TODAY"), jobs: t("TECH.TAB_JOBS"), me: t("TECH.TAB_ME") }} />
    </div>
  );
}
