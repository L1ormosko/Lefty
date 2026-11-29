import type { ReactNode } from "react";
import { MenuIcon, TopNav, buttonClass, cx } from "@/components/ui";
import { LocaleSwitcherForPage } from "../_components/LocaleSwitcherForPage";
import { loadAccountSummary } from "../_lib/account-queries";
import { requireFullSession } from "../_lib/page-context";
import { AppSidebar, type AppSidebarGroup } from "./_components/AppSidebar";
import { GlobalSearch } from "./_components/GlobalSearch";
import { NotificationBell } from "./_components/NotificationBell";
import { UserMenu } from "./_components/UserMenu";
import { NAVIGATION_GROUPS, getNavigation } from "./navigation";

/**
 * Authenticated workspace shell. The session is checked here, on the server, for every page in
 * the group: no session -> login; password accepted but MFA outstanding -> the MFA step. The
 * Pages repeat this check themselves (layouts do not guard pages). The navigation is computed from the actor's permissions on the server, so links the user may not
 * use are never sent to the browser.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const { actor, t, locale, timeZone } = await requireFullSession();

  const [identity, navigation] = await Promise.all([loadAccountSummary(actor), getNavigation(actor)]);
  const groups: AppSidebarGroup[] = NAVIGATION_GROUPS.map((group) => ({
    id: group.id,
    label: group.labelKey ? t(group.labelKey) : undefined,
    items: navigation.filter((item) => item.group === group.id).map((item) => ({ id: item.id, label: t(item.labelKey), href: item.href })),
  }));
  const canSearchJobs = navigation.some((item) => item.id === "jobs");
  const sidebar = <AppSidebar label={t("SHELL.MAIN_NAVIGATION")} productName={t("SHELL.PRODUCT_NAME")} tenantName={identity.tenantName} groups={groups} />;

  return (
    <div className="flex min-h-screen">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2"
      >
        {t("SHELL.SKIP_TO_CONTENT")}
      </a>
      <div className="hidden shrink-0 border-e border-line bg-surface lg:block">
        <div className="sticky top-0 h-screen">{sidebar}</div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <TopNav
          start={
            <details className="relative lg:hidden">
              <summary aria-label={t("SHELL.OPEN_MENU")} className={cx(buttonClass("ghost", "md"), "w-9 cursor-pointer list-none !px-0")}>
                <MenuIcon width={18} height={18} />
              </summary>
              <div className="absolute start-0 z-30 mt-2 h-[32rem] overflow-hidden rounded-xl shadow-overlay">{sidebar}</div>
            </details>
          }
          center={canSearchJobs ? <GlobalSearch t={t} /> : null}
          end={
            <>
              <LocaleSwitcherForPage />
              <NotificationBell actor={actor} t={t} locale={locale} timeZone={timeZone} />
              <UserMenu identity={identity} t={t} />
            </>
          }
        />
        <main id="main-content" className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
