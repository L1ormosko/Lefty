import { cx, focusRing } from "./cx";

export interface TabItem {
  id: string;
  /** Already-translated tab text. */
  label: string;
  href: string;
  isCurrent: boolean;
  /** Optional count shown after the label ("Unassigned 4"). */
  count?: number;
}

export interface TabsProps {
  /** Accessible name of the tab navigation. */
  label: string;
  items: TabItem[];
}

/**
 * Link tabs: each tab is a URL (a filter or a sub-page), so they work without script, can be
 * bookmarked and keep server rendering. Marked up as navigation with `aria-current`, not as an
 * ARIA tablist (that pattern is for in-page panels).
 */
export function Tabs({ label, items }: TabsProps) {
  return (
    <nav aria-label={label} className="flex gap-1 overflow-x-auto border-b border-line">
      {items.map((item) => (
        <a
          key={item.id}
          href={item.href}
          aria-current={item.isCurrent ? "page" : undefined}
          className={cx(
            "-mb-px inline-flex shrink-0 items-center gap-2 rounded-t-md border-b-2 px-3 py-2.5 text-sm",
            focusRing,
            item.isCurrent ? "border-brand-600 font-semibold text-brand-700" : "border-transparent text-ink-muted hover:text-ink",
          )}
        >
          {item.label}
          {item.count !== undefined ? (
            <span className={cx("rounded-full px-2 py-0.5 text-xs tabular-nums", item.isCurrent ? "bg-brand-50 text-brand-700" : "bg-surface-sunken text-ink-muted")}>
              {item.count}
            </span>
          ) : null}
        </a>
      ))}
    </nav>
  );
}
