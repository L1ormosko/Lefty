import type { ReactNode } from "react";

export interface PageHeaderProps {
  /** Already-translated page title (the page's single h1). */
  title: string;
  /** One sentence under the title. */
  description?: string;
  /** Small line above the title (a date, a breadcrumb). */
  eyebrow?: string;
  /** The ONE primary action of the screen (§24.3), at the end of the header; secondary actions go in a Menu next to it. */
  actions?: ReactNode;
}

/** Common page heading: title, short description, actions at the end. */
export function PageHeader({ title, description, eyebrow, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow ? <p className="text-sm font-medium text-ink-muted">{eyebrow}</p> : null}
        <h1 className="text-2xl font-semibold text-ink">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-sm text-ink-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
