import type { ReactNode } from "react";

export interface DetailRowProps {
  /** Already-translated label of the fact ("Contact", "Next follow-up"). */
  label: string;
  children: ReactNode;
}

/**
 * One fact in a drawer or a side panel: a quiet label column and the value, rows separated by a hairline (the layout of the
 * job drawer, shared by the lead and recovery drawers). Stacks on narrow screens.
 */
export function DetailRow({ label, children }: DetailRowProps) {
  return (
    <section className="grid gap-1 border-t border-line pt-3 first:border-t-0 first:pt-0 sm:grid-cols-[8.5rem_1fr] sm:gap-4">
      <h3 className="text-sm text-ink-muted">{label}</h3>
      <div className="min-w-0 text-sm text-ink">{children}</div>
    </section>
  );
}
