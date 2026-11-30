import type { ReactNode } from "react";
import { cx, focusRing } from "./cx";

export interface TopNavProps {
  /** Leading slot: the wordmark (and, on small screens, the menu toggle). */
  start?: ReactNode;
  /** Middle slot: the section links (`TopNavLink`s inside a `<nav>`). */
  center?: ReactNode;
  /** Trailing slot: search pill, notifications, language, user menu. */
  end?: ReactNode;
}

/**
 * The deep-teal top bar (banner landmark) with three slots; it contains no behaviour of its own. Content inside is drawn
 * for a dark ground (white text, `onDark` buttons).
 */
export function TopNav({ start, center, end }: TopNavProps) {
  return (
    <header className="bg-deep text-white">
      <div className="mx-auto flex h-16 max-w-[90rem] items-center gap-4 px-4 sm:px-6 lg:gap-6 lg:px-8">
        <div className="flex shrink-0 items-center gap-2">{start}</div>
        <div className="min-w-0 flex-1">{center}</div>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">{end}</div>
      </div>
    </header>
  );
}

export interface TopNavLinkProps {
  href: string;
  /** Already-translated section name. */
  children: ReactNode;
  isCurrent?: boolean;
}

/** One section link of the top bar: a quiet word, the current section in a soft pill. */
export function TopNavLink({ href, children, isCurrent }: TopNavLinkProps) {
  return (
    <a
      href={href}
      aria-current={isCurrent ? "page" : undefined}
      className={cx(
        "inline-flex h-9 items-center whitespace-nowrap rounded-full px-3.5 text-sm font-medium transition-colors",
        focusRing,
        "focus-visible:ring-offset-deep",
        isCurrent ? "bg-white/[0.14] text-white" : "text-deep-muted hover:bg-white/[0.08] hover:text-white",
      )}
    >
      {children}
    </a>
  );
}
