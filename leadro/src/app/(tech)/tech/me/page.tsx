import { LogOutIcon, UserProfileCard, buttonClass, cx } from "@/components/ui";
import { logoutAction } from "../../../_actions/session";
import { LocaleSwitcherForPage } from "../../../_components/LocaleSwitcherForPage";
import { loadAccountSummary } from "../../../_lib/account-queries";
import { requireFullSession } from "../../../_lib/page-context";

/** "Me": who is signed in, the language, security settings and sign out. Nothing administrative (§5.10). */
export default async function TechMePage() {
  const { actor, t } = await requireFullSession();
  const identity = await loadAccountSummary(actor);
  return (
    <div className="space-y-5">
      <h1 className="-mx-4 bg-deep px-4 pb-5 pt-2 text-2xl font-semibold text-white">{t("TECH.TAB_ME")}</h1>
      <section className="rounded-panel border border-line bg-surface p-2">
        <UserProfileCard name={identity.displayName} email={identity.email} subtitle={identity.tenantName} />
      </section>
      <section className="flex items-center justify-between gap-3 rounded-panel border border-line bg-surface p-4">
        <span className="text-sm font-medium text-ink">{t("COMMON.LANGUAGE")}</span>
        <LocaleSwitcherForPage />
      </section>
      <a href="/account/security" className={cx(buttonClass("secondary", "lg"), "w-full")}>
        {t("ACCOUNT.SECURITY_TITLE")}
      </a>
      <form action={logoutAction}>
        <button type="submit" className={cx(buttonClass("ghost", "lg"), "w-full text-danger")}>
          <LogOutIcon className="rtl:-scale-x-100" />
          {t("AUTH.SIGN_OUT")}
        </button>
      </form>
    </div>
  );
}
