import type { ReactNode } from "react";
import { cx, focusRing } from "./cx";

export interface SidebarItem {
  id: string;
  /** Already-translated link text. */
  label: string;
  href: string;
  icon?: ReactNode;
  /** Marks the page the user is on (aria-current). Computed by the caller. */
  isCurrent?: boolean;
}

export interface SidebarGroup {
  id: string;
  /** Already-translated group heading ("Operations"). Omit for an unlabelled first group. */
  label?: string;
  items: SidebarItem[];
}

export interface SidebarProps {
  /** Accessible name of the navigation landmark. */
  label: string;
  /** Flat list of links (one unlabelled group). Ignored when `groups` is given. */
  items?: SidebarItem[];
  /** Links in labelled sections (workspaces). Empty groups are not drawn. */
  groups?: SidebarGroup[];
  /** Slot above the links, typically the product/tenant name. */
  header?: ReactNode;
  /** Slot below the links, typically a UserProfileCard. */
  footer?: ReactNode;
}

function SidebarLink({ item }: { item: SidebarItem }) {
  return (
    <a
      href={item.href}
      aria-current={item.isCurrent ? "page" : undefined}
      className={cx(
        "flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-start transition-colors",
        focusRing,
        item.isCurrent ? "bg-brand-50 font-semibold text-brand-700" : "text-ink-muted hover:bg-surface-sunken hover:text-ink",
      )}
    >
      {item.icon ? <span className={cx("shrink-0", item.isCurrent ? "text-brand-600" : "text-ink-subtle")}>{item.icon}</span> : null}
      <span className="truncate">{item.label}</span>
    </a>
  );
}

/** Vertical navigation. Presentation only: which items exist and which is current is decided elsewhere. */
export function Sidebar({ label, items, groups, header, footer }: SidebarProps) {
  const sections: SidebarGroup[] = (groups ?? [{ id: "main", items: items ?? [] }]).filter((group) => group.items.length > 0);
  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-e border-line bg-surface">
      {header ? <div className="px-4 pb-3 pt-5">{header}</div> : null}
      <nav aria-label={label} className="flex-1 space-y-5 overflow-y-auto px-3 py-2">
        {sections.map((group) => (
          <div key={group.id}>
            {group.label ? (
              <p id={`nav-group-${group.id}`} className="mb-1 px-3 text-xs font-semibold uppercase tracking-wide text-ink-subtle">
                {group.label}
              </p>
            ) : null}
            <ul className="space-y-0.5" aria-labelledby={group.label ? `nav-group-${group.id}` : undefined}>
              {group.items.map((item) => (
                <li key={item.id}>
                  <SidebarLink item={item} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      {footer ? <div className="border-t border-line p-3">{footer}</div> : null}
    </aside>
  );
}
