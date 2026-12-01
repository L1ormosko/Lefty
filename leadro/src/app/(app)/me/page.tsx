import { EmptyState, PageHeader } from "@/components/ui";
import { MyAccountSections } from "../../_components/people/MyAccount";
import { loadAccountSummary } from "../../_lib/account-queries";
import { requireFullSession } from "../../_lib/page-context";

/**
 * My account (spec 5.11 employee self-service) for office employees: the same sections as the field app's Account tab —
 * own published metrics with evidence counts, training, certifications, coaching notes shared with me, my challenges.
 */
export default async function MyAccountPage() {
  const { actor, t, locale, timeZone } = await requireFullSession();
  const identity = await loadAccountSummary(actor);
  return (
    <div className="mx-auto max-w-[86rem] space-y-6">
      <PageHeader eyebrow={identity.displayName} title={t("ME.TITLE")} description={t("ME.INTRO")} />
      {actor.employeeId ? (
        <MyAccountSections actor={actor} t={t} locale={locale} timeZone={timeZone} />
      ) : (
        <div className="rounded-panel border border-line bg-surface">
          <EmptyState title={t("ME.NO_EMPLOYEE_TITLE")} description={t("ME.NO_EMPLOYEE_DESCRIPTION")} />
        </div>
      )}
    </div>
  );
}
