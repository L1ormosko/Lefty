import type { ReactNode } from "react";
import { cx } from "./cx";

export interface ToolbarProps {
  /** Accessible name of the toolbar group ("Filters"). */
  label: string;
  /** Leading controls: search, filters. */
  children: ReactNode;
  /** Trailing controls: a reset link, a view switch. */
  end?: ReactNode;
  className?: string;
}

/**
 * A row of controls above a list. A plain labelled group (not `role="toolbar"`, which requires
 * arrow-key navigation between its items): every control stays reachable with Tab.
 */
export function Toolbar({ label, children, end, className }: ToolbarProps) {
  return (
    <div role="group" aria-label={label} className={cx("flex flex-wrap items-end gap-3", className)}>
      <div className="flex min-w-0 flex-1 flex-wrap items-end gap-3">{children}</div>
      {end ? <div className="flex items-center gap-2">{end}</div> : null}
    </div>
  );
}
