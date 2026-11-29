"use client";

import { usePathname } from "next/navigation";
import { HomeIcon, ListIcon, UserIcon, cx } from "@/components/ui";

export interface BottomNavProps {
  label: string;
  items: { home: string; jobs: string; me: string };
}

const TABS = [
  { key: "home", href: "/tech", icon: HomeIcon },
  { key: "jobs", href: "/tech/jobs", icon: ListIcon },
  { key: "me", href: "/tech/me", icon: UserIcon },
] as const;

/** The field app's bottom navigation: three big targets within thumb reach (≥ 56 px tall). */
export function BottomNav({ label, items }: BottomNavProps) {
  const pathname = usePathname();
  const isCurrent = (href: string) => (href === "/tech" ? pathname === "/tech" : pathname.startsWith(href));
  return (
    <nav aria-label={label} className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto grid max-w-md grid-cols-3">
        {TABS.map(({ key, href, icon: Icon }) => {
          const current = isCurrent(href);
          return (
            <li key={key}>
              <a
                href={href}
                aria-current={current ? "page" : undefined}
                className={cx("flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium", current ? "text-brand-700" : "text-ink-muted")}
              >
                <Icon width={22} height={22} />
                {items[key]}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
