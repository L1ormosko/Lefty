import { cx } from "./cx";

export interface SkeletonProps {
  /** Size and shape, e.g. "h-4 w-32" or "h-24 w-full rounded-xl". */
  className?: string;
}

/** Grey placeholder block shown while a section loads (never a blank screen). Hidden from assistive tech. */
export function Skeleton({ className }: SkeletonProps) {
  return <span aria-hidden="true" className={cx("block animate-shimmer rounded-md bg-surface-sunken motion-reduce:animate-none", className)} />;
}

export interface SkeletonListProps {
  /** Translated "Loading…" text, announced once to screen readers. */
  label: string;
  rows?: number;
}

/** A loading list: a few rows of placeholder lines plus a polite live region. */
export function SkeletonList({ label, rows = 4 }: SkeletonListProps) {
  return (
    <div role="status" className="space-y-4 p-5">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-3">
          <Skeleton className="h-9 w-9 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
        </div>
      ))}
    </div>
  );
}
