import type { ReactNode } from "react";
import { cx } from "./cx";

export interface CardProps {
  /** Already-translated heading. Omit for a plain surface. */
  title?: string;
  /** One line under the title. */
  description?: string;
  /** Trailing header content: a link, a small button, a count. */
  action?: ReactNode;
  /** Removes the body padding (tables and lists that run edge to edge). */
  flush?: boolean;
  /** Heading level of the title; pages keep a correct outline (h1 page, h2 sections). */
  as?: "h2" | "h3";
  className?: string;
  children?: ReactNode;
}

/** The basic surface of every screen: white, rounded-xl, hairline border, soft shadow. */
export function Card({ title, description, action, flush, as: Heading = "h2", className, children }: CardProps) {
  return (
    <section className={cx("rounded-xl border border-line bg-surface shadow-card", className)}>
      {title || action ? (
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            {title ? <Heading className="text-sm font-semibold text-ink">{title}</Heading> : null}
            {description ? <p className="mt-0.5 text-xs text-ink-muted">{description}</p> : null}
          </div>
          {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
        </header>
      ) : null}
      <div className={flush ? undefined : "p-5"}>{children}</div>
    </section>
  );
}
