import type { ReactNode } from "react";
import { cx, focusRing } from "./cx";

export interface MenuProps {
  /** Visible content of the trigger (text and/or icon). */
  trigger: ReactNode;
  /** Accessible name when the trigger shows only an icon. */
  triggerLabel?: string;
  triggerClassName?: string;
  /** Which edge of the trigger the panel lines up with (logical: "end" is the left edge in RTL). */
  align?: "start" | "end";
  panelClassName?: string;
  children: ReactNode;
}

/**
 * Simple disclosure menu on a native `<details>`: opens with Enter/Space or a click, closes on a
 * second press, needs no client script and works in server components. Items are ordinary links
 * and buttons (`MenuItem`), reached with Tab. Deliberately not an ARIA `menu` (which promises
 * arrow-key navigation it would not deliver).
 */
export function Menu({ trigger, triggerLabel, triggerClassName, align = "end", panelClassName, children }: MenuProps) {
  return (
    <details className="group relative">
      <summary
        className={cx("flex cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden", focusRing, triggerClassName)}
        aria-label={triggerLabel}
      >
        {trigger}
      </summary>
      <div
        className={cx(
          "absolute z-30 mt-2 min-w-56 rounded-panel border border-line bg-surface p-1.5 text-ink shadow-overlay",
          align === "end" ? "end-0" : "start-0",
          panelClassName,
        )}
      >
        {children}
      </div>
    </details>
  );
}

export interface MenuItemProps {
  href?: string;
  icon?: ReactNode;
  children: ReactNode;
  /** For a button item inside a `<form>`: "submit". */
  type?: "button" | "submit";
  /** Marks the link of the page the user is on (navigation menus). */
  isCurrent?: boolean;
}

/** One row of a Menu: a link when `href` is given, else a button. */
export function MenuItem({ href, icon, children, type = "button", isCurrent }: MenuItemProps) {
  const classes = cx("flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-start text-sm hover:bg-surface-sunken", isCurrent ? "bg-teal-50 font-semibold text-deep" : "text-ink", focusRing);
  const content = (
    <>
      {icon ? <span className="text-ink-muted">{icon}</span> : null}
      <span className="min-w-0 flex-1">{children}</span>
    </>
  );
  return href ? (
    <a href={href} className={classes} aria-current={isCurrent ? "page" : undefined}>
      {content}
    </a>
  ) : (
    <button type={type} className={classes}>
      {content}
    </button>
  );
}
