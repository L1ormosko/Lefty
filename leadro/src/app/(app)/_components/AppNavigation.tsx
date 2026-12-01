"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { BuildingIcon, CloseIcon, GearIcon, GlobeIcon, Menu, MenuIcon, MenuItem, ShieldIcon, SitemapIcon, TopNavLink, UserIcon, buttonClass, cx, focusRing } from "@/components/ui";

export interface AppNavigationLink {
  id: string;
  /** Translated link text. */
  label: string;
  href: string;
  /** Every page of the section this link stands for (it is current on each of them). Defaults to `href`. */
  sectionHrefs?: string[];
  /** Pages folded into this section (listed under it in the small-screen menu). */
  children?: AppNavigationLink[];
}

export interface AppNavigationProps {
  /** Accessible name of the navigation landmark (translated). */
  label: string;
  /** Sections of the top bar, already filtered by permission on the server. */
  bar: AppNavigationLink[];
  /** Company set-up screens (gear menu), already filtered. */
  settings: AppNavigationLink[];
  /** Translated "Settings" (the gear's name and the menu heading). */
  settingsLabel: string;
}

/** Icons of the settings menu (decorative; the label is the link text). */
const SETTINGS_ICONS: Record<string, ReactNode> = {
  company: <BuildingIcon />,
  organization: <SitemapIcon />,
  users: <UserIcon />,
  roles: <ShieldIcon />,
  localization: <GlobeIcon />,
};

/** Marks the link of the page the user is on; the server cannot know the pathname in a layout. */
export function isCurrentPath(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** A bar link is current on any page of its section. */
const isCurrentSection = (pathname: string, item: AppNavigationLink): boolean => (item.sectionHrefs ?? [item.href]).some((href) => isCurrentPath(pathname, href));

/**
 * Desktop navigation in the deep-teal bar: the sections as quiet words (the current one in a soft pill), then a gear menu
 * with the company set-up screens. One landmark holds both, so "main navigation" lists every place the person may go.
 */
export function AppNavigation({ label, bar, settings, settingsLabel }: AppNavigationProps) {
  const pathname = usePathname();
  const settingsCurrent = settings.some((item) => isCurrentPath(pathname, item.href));
  return (
    <nav aria-label={label} className="hidden items-center gap-1 lg:flex">
      {bar.map((item) => (
        <TopNavLink key={item.id} href={item.href} isCurrent={isCurrentSection(pathname, item)}>
          {item.label}
        </TopNavLink>
      ))}
      {settings.length > 0 ? (
        <Menu
          align="start"
          triggerLabel={settingsLabel}
          triggerClassName={cx(
            "inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors focus-visible:ring-offset-deep",
            settingsCurrent ? "bg-white/[0.14] text-white" : "text-deep-muted hover:bg-white/[0.08] hover:text-white",
          )}
          trigger={<GearIcon width={18} height={18} />}
          panelClassName="w-64"
        >
          <p className="px-3 pb-1 pt-1.5 text-xs font-semibold text-ink-muted">{settingsLabel}</p>
          {settings.map((item) => (
            <MenuItem key={item.id} href={item.href} icon={SETTINGS_ICONS[item.id]} isCurrent={isCurrentPath(pathname, item.href)}>
              {item.label}
            </MenuItem>
          ))}
        </Menu>
      ) : null}
    </nav>
  );
}

export interface MobileNavigationProps extends AppNavigationProps {
  openLabel: string;
  /** Extra content at the top of the panel (the search field). */
  top?: ReactNode;
}

/** Below the desktop breakpoint: a menu button in the bar that opens every link (sections, then settings) as a panel. */
export function MobileNavigation({ label, bar, settings, settingsLabel, openLabel, top }: MobileNavigationProps) {
  const pathname = usePathname();
  const link = (item: AppNavigationLink) => {
    const current = isCurrentPath(pathname, item.href);
    return (
      <li key={item.id}>
        <a
          href={item.href}
          aria-current={current ? "page" : undefined}
          className={cx("flex min-h-11 items-center rounded-lg px-3 text-base", focusRing, current ? "bg-teal-50 font-semibold text-deep" : "text-ink hover:bg-surface-sunken")}
        >
          {item.label}
        </a>
        {item.children && item.children.length > 0 ? <ul className="ms-4 mt-0.5 space-y-0.5 border-s border-line ps-2">{item.children.map(link)}</ul> : null}
      </li>
    );
  };
  return (
    <details className="group lg:hidden">
      <summary aria-label={openLabel} className={cx(buttonClass("onDark", "md"), "w-10 cursor-pointer list-none !px-0 focus-visible:ring-offset-deep")}>
        <MenuIcon width={18} height={18} className="group-open:hidden" />
        <CloseIcon width={18} height={18} className="hidden group-open:block" />
      </summary>
      <div className="absolute inset-x-0 top-16 z-30 border-b border-line bg-surface p-4 text-ink shadow-overlay">
        {top}
        <nav aria-label={label} className="mt-3 space-y-4">
          <ul className="space-y-0.5">{bar.map(link)}</ul>
          {settings.length > 0 ? (
            <div>
              <p className="px-3 pb-1 text-xs font-semibold text-ink-muted">{settingsLabel}</p>
              <ul className="space-y-0.5">{settings.map(link)}</ul>
            </div>
          ) : null}
        </nav>
      </div>
    </details>
  );
}
