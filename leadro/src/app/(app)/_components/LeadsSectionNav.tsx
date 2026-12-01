import { SegmentedNav } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import type { Actor } from "@/server/core";
import { getNavigation, sectionPages } from "../navigation";

/**
 * The switcher at the top of the Leads section (Leads · Recovery · Follow-ups), built from the same permission-filtered
 * navigation as the bar: a page the person may not open is never offered. Nothing renders when only one page is visible.
 */
export async function LeadsSectionNav({ actor, t, current }: { actor: Actor; t: TranslateFn; current: "leads" | "recovery" | "follow-ups" }) {
  const pages = sectionPages(await getNavigation(actor), "leads");
  return (
    <SegmentedNav
      label={t("LEADS.SECTION_NAV")}
      items={pages.map((page) => ({ id: page.id, label: t(page.labelKey), href: page.href, isCurrent: page.id === current }))}
    />
  );
}
