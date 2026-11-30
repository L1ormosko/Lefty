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
    <nav aria-label={label} className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto grid max-w-md grid-cols-3">
        {TABS.map(({ key, href, icon: Icon }) => {
          const current = isCurrent(href);
          return (
            <li key={key}>
              <a
                href={href}
                aria-current={current ? "page" : undefined}
                className={cx("group flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium focus-visible:outline-none", current ? "font-semibold text-deep" : "text-ink-muted")}
              >
                <span className={cx("flex h-7 w-14 items-center justify-center rounded-full group-focus-visible:ring-2 group-focus-visible:ring-teal", current && "bg-teal-100")}>
                  <Icon width={20} height={20} />
                </span>
                {items[key]}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
