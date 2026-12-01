import type { ReactNode } from "react";
import { cx, focusRing } from "./cx";

export interface FigurePanelProps {
  /** Accessible name of the group of figures ("This quarter's money"). */
  label: string;
  children: ReactNode;
  className?: string;
  /** Columns at `lg` (cells wrap below). */
  columns?: 2 | 3 | 4 | 5;
}

const columnClasses = { 2: "lg:grid-cols-2", 3: "lg:grid-cols-3", 4: "lg:grid-cols-4", 5: "lg:grid-cols-5" } as const;

/**
 * ONE bordered panel holding a few figures side by side, separated by hairlines (the Home KPI panel's pattern): never a
 * row of identical icon-chip cards. Cells are `Figure`s.
 */
export function FigurePanel({ label, children, className, columns = 4 }: FigurePanelProps) {
  return (
    <section aria-label={label} className={cx("overflow-hidden rounded-panel border border-line bg-surface", className)}>
      <div className={cx("-mb-px -ms-px grid sm:grid-cols-2", columnClasses[columns])}>{children}</div>
    </section>
  );
}

export interface FigureProps {
  /** Already-translated name of the number ("Collected"). */
  label: string;
  /** Already-formatted value ("$12,400.00"); several values (one per currency) are passed as several lines. */
  value: string | string[];
  /** Coral number: something needs attention (open exceptions, waiting approvals). */
  hot?: boolean;
  /** Quiet line under the label ("Last 90 days · 214 payments"). */
  note?: ReactNode;
  /** A small tag next to the label ("Estimate"). */
  tag?: ReactNode;
  /** Something drawn next to the number (a `Sparkline`). */
  aside?: ReactNode;
  /** The whole cell links to the list behind the number. */
  href?: string;
}

/** One figure of a `FigurePanel`: a big tabular number, its name, an optional note and trend. */
export function Figure({ label, value, hot = false, note, tag, aside, href }: FigureProps) {
  const values = Array.isArray(value) ? value : [value];
  const body = (
    <>
      <span className="flex items-end justify-between gap-3">
        <span className="min-w-0">
          {values.map((line, index) => (
            <span key={index} className={cx("block font-semibold leading-tight tabular-nums", index === 0 ? "text-[1.75rem]" : "mt-1 text-lg", hot ? "text-coral-700" : "text-ink")}>
              {line}
            </span>
          ))}
        </span>
        {aside}
      </span>
      <span className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink-muted">
        {label}
        {tag}
      </span>
      {note ? <span className="mt-1 block text-xs text-ink-muted">{note}</span> : null}
    </>
  );
  const cell = "block h-full border-b border-s border-line px-5 py-5";
  return href ? (
    <a href={href} className={cx(cell, "transition-colors hover:bg-surface-subtle", focusRing, "focus-visible:ring-inset focus-visible:ring-offset-0")}>
      {body}
    </a>
  ) : (
    <div className={cell}>{body}</div>
  );
}
