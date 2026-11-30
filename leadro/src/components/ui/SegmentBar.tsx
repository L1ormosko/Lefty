import { cx } from "./cx";

export interface Segment {
  id: string;
  /** Already-translated name of the part ("Done"). */
  label: string;
  value: number;
  /** Already-formatted value for the legend ("11"). */
  display: string;
  /** Background class of the bar part and the legend swatch, e.g. "bg-teal". */
  colorClass: string;
}

export interface SegmentBarProps {
  segments: Segment[];
  /** Accessible summary of the whole bar ("11 of 34 done, 4 in the field, …"); the legend repeats it visibly. */
  label: string;
  className?: string;
}

/**
 * One horizontal bar split into parts of a whole (the day: done / in the field / planned / no technician), with a legend
 * that names every part and its number, so the bar never depends on colour alone. Parts with 0 are left out of the bar
 * but stay in the legend. Logical direction: the first part starts at the reading start (right in Hebrew).
 */
export function SegmentBar({ segments, label, className }: SegmentBarProps) {
  const total = segments.reduce((sum, segment) => sum + Math.max(segment.value, 0), 0);
  return (
    <div className={className}>
      <div role="img" aria-label={label} className="flex h-2.5 overflow-hidden rounded-full bg-surface-sunken">
        {total > 0
          ? segments
              .filter((segment) => segment.value > 0)
              .map((segment) => <span key={segment.id} className={cx("h-full first:rounded-s-full last:rounded-e-full [&:not(:first-child)]:border-s-2 [&:not(:first-child)]:border-surface", segment.colorClass)} style={{ width: `${(segment.value / total) * 100}%` }} />)
          : null}
      </div>
      <ul aria-hidden="true" className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
        {segments.map((segment) => (
          <li key={segment.id} className="inline-flex items-center gap-1.5">
            <span className={cx("h-2 w-2 rounded-sm", segment.colorClass)} />
            <span>{segment.label}</span>
            <span className="font-semibold text-ink">{segment.display}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
