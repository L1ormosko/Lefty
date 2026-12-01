import { cx, focusRing } from "./cx";

export interface SegmentedNavItem {
  id: string;
  /** Already-translated label. */
  label: string;
  href: string;
  isCurrent: boolean;
}

export interface SegmentedNavProps {
  /** Accessible name of the navigation ("Leads section"). */
  label: string;
  items: SegmentedNavItem[];
  className?: string;
}

/**
 * The pages of one section as a compact pill switcher (Leads · Recovery · Follow-ups), above the page title. Plain links in
 * a labelled navigation with `aria-current`: works without script, and a section page is one click from its siblings.
 * Renders nothing for a single page (there is nothing to switch to).
 */
export function SegmentedNav({ label, items, className }: SegmentedNavProps) {
  if (items.length < 2) return null;
  return (
    <nav aria-label={label} className={cx("inline-flex max-w-full gap-0.5 overflow-x-auto rounded-full border border-line bg-surface-sunken p-0.5", className)}>
      {items.map((item) => (
        <a
          key={item.id}
          href={item.href}
          aria-current={item.isCurrent ? "page" : undefined}
          className={cx(
            "inline-flex h-8 shrink-0 items-center rounded-full px-3.5 text-sm transition-colors",
            focusRing,
            item.isCurrent ? "bg-surface font-semibold text-deep shadow-raised" : "text-ink-muted hover:text-ink",
          )}
        >
          {item.label}
        </a>
      ))}
    </nav>
  );
}
