import type { ReactNode } from "react";
import { InboxIcon } from "./icons";

export interface EmptyStateProps {
  title: string;
  /** Explains what to do next (§24.3). */
  description: string;
  /** Optional primary action, e.g. a button. */
  action?: ReactNode;
  /** Replaces the default inbox icon (decorative). */
  icon?: ReactNode;
}

/** Placeholder for lists/tables with no content. */
export function EmptyState({ title, description, action, icon }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-1.5 px-6 py-10 text-center">
      <span className="mb-1 text-ink-subtle">
        {icon ?? <InboxIcon width={22} height={22} />}
      </span>
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      <p className="max-w-md text-sm text-ink-muted">{description}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
