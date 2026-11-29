"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import {
  BriefcaseIcon,
  BuildingIcon,
  GlobeIcon,
  HomeIcon,
  RouteIcon,
  ShieldIcon,
  SitemapIcon,
  TruckIcon,
  UserIcon,
  UsersIcon,
  Sidebar,
} from "@/components/ui";

export interface AppSidebarGroup {
  id: string;
  /** Translated section heading; omitted for the first section. */
  label?: string;
  /** Items the server already filtered by permission, with translated labels. */
  items: Array<{ id: string; label: string; href: string }>;
}

export interface AppSidebarProps {
  /** Accessible name of the navigation landmark (translated). */
  label: string;
  /** Product / company name shown above the links. */
  productName: string;
  tenantName: string;
  groups: AppSidebarGroup[];
}

/** Icon per navigation item id (decorative; the label is the link text). */
const ICONS: Record<string, ReactNode> = {
  overview: <HomeIcon width={18} height={18} />,
  jobs: <BriefcaseIcon width={18} height={18} />,
  dispatch: <RouteIcon width={18} height={18} />,
  "my-day": <TruckIcon width={18} height={18} />,
  company: <BuildingIcon width={18} height={18} />,
  organization: <SitemapIcon width={18} height={18} />,
  employees: <UsersIcon width={18} height={18} />,
  users: <UserIcon width={18} height={18} />,
  roles: <ShieldIcon width={18} height={18} />,
  localization: <GlobeIcon width={18} height={18} />,
};

/** Marks the link of the page the user is on; the server cannot know the pathname in a layout. */
function isCurrentPath(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function AppSidebar({ label, productName, tenantName, groups }: AppSidebarProps) {
  const pathname = usePathname();
  return (
    <Sidebar
      label={label}
      header={
        <div className="flex items-center gap-3 px-1">
          <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-ink-inverse">
            {Array.from(productName)[0]}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-wide text-ink">{productName}</p>
            <p className="truncate text-xs text-ink-muted">{tenantName}</p>
          </div>
        </div>
      }
      groups={groups.map((group) => ({
        ...group,
        items: group.items.map((item) => ({ ...item, icon: ICONS[item.id], isCurrent: isCurrentPath(pathname, item.href) })),
      }))}
    />
  );
}
