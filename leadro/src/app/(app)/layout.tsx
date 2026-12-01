import type { ReactNode } from "react";
import Link from "next/link";
import { SearchIcon, TopNav, Wordmark, focusRing, cx } from "@/components/ui";
import { LocaleSwitcherForPage } from "../_components/LocaleSwitcherForPage";
import { loadAccountSummary } from "../_lib/account-queries";
import { requireFullSession } from "../_lib/page-context";
import { AppNavigation, MobileNavigation, type AppNavigationLink } from "./_components/AppNavigation";
import { GlobalSearch } from "./_components/GlobalSearch";
import { NotificationBell } from "./_components/NotificationBell";
import { UserMenu } from "./_components/UserMenu";
import { foldSections, getNavigation } from "./navigation";

/**
 * Authenticated workspace shell: the deep-teal top bar (wordmark, sections, search pill, notifications, language, account)
 * over a calm grey canvas. The session is checked here, on the server, for every page in the group: no session -> login;
 * password accepted but MFA outstanding -> the MFA step. Pages repeat this check themselves (layouts do not guard pages).
 * The navigation is computed from the actor's permissions on the server, so links the user may not use are never sent to
 * the browser. Pages own their width (`max-w-[86rem]`, the bar's content width) so a page can also bleed edge to edge
 * (the Home header band).
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const { actor, t, locale, timeZone } = await requireFullSession();

  const [identity, navigation] = await Promise.all([loadAccountSummary(actor), getNavigation(actor)]);
  const linksOf = (group: "bar" | "settings"): AppNavigationLink[] =>
    foldSections(navigation.filter((item) => item.group === group)).map((item) => ({
      id: item.id,
      label: t(item.labelKey),
      href: item.href,
      sectionHrefs: item.sectionHrefs,
      children: navigation.filter((child) => child.parent === item.id).map((child) => ({ id: child.id, label: t(child.labelKey), href: child.href })),
    }));
  const nav = { label: t("SHELL.MAIN_NAVIGATION"), bar: linksOf("bar"), settings: linksOf("settings"), settingsLabel: t("NAV.SETTINGS") };
  const canSearchJobs = navigation.some((item) => item.id === "jobs");

  return (
    <div className="relative flex min-h-screen flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2"
      >
        {t("SHELL.SKIP_TO_CONTENT")}
      </a>
      <TopNav
        start={
          <>
            <MobileNavigation {...nav} openLabel={t("SHELL.OPEN_MENU")} top={canSearchJobs ? <GlobalSearch t={t} id="global-search-mobile" /> : null} />
            <Link href="/" className={cx("rounded-md focus-visible:ring-offset-deep", focusRing)}>
              <Wordmark tone="light" height={26} />
            </Link>
          </>
        }
        center={<AppNavigation {...nav} />}
        end={
          <>
            {canSearchJobs ? (
              <>
                {/* The bar holds more sections since wave 2b: the full search pill only where it fits, a search button
                    (to the jobs list's search) in between; below lg the menu carries the search field. */}
                <div className="hidden w-64 2xl:block">
                  <GlobalSearch t={t} tone="onDark" />
                </div>
                <Link href="/jobs" aria-label={t("SHELL.SEARCH_LABEL")} className={cx("hidden h-10 w-10 items-center justify-center rounded-full text-deep-muted hover:bg-white/10 hover:text-white focus-visible:ring-offset-deep lg:inline-flex 2xl:hidden", focusRing)}>
                  <SearchIcon />
                </Link>
              </>
            ) : null}
            <div className="hidden sm:block">
              <LocaleSwitcherForPage tone="onDark" />
            </div>
            <NotificationBell actor={actor} t={t} locale={locale} timeZone={timeZone} />
            <UserMenu identity={identity} t={t} />
          </>
        }
      />
      <main id="main-content" className="flex-1 px-4 pb-12 pt-6 sm:px-6 lg:px-8 lg:pt-8">
        {children}
      </main>
    </div>
  );
}
