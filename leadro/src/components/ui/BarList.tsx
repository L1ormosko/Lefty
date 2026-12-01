import { cx } from "./cx";

export interface BarListItem {
  id: string;
  /** Already-translated name of the row (a branch, a state, a lead source). */
  label: string;
  /** The value the bar length is drawn from. Only rows of the SAME unit (and currency) belong in one list. */
  value: number;
  /** Already-formatted value shown at the end of the row ("$12,400.00", "42 %"). */
  display: string;
  /** Optional quiet line under the label ("38 visits counted"). */
  note?: string;
}

export interface BarListProps {
  items: BarListItem[];
  /** Accessible name of the list. */
  label: string;
  className?: string;
  tone?: "teal" | "sun" | "coral";
}

const tones = { teal: "bg-teal", sun: "bg-sun", coral: "bg-coral" } as const;

/**
 * Rows of name, a thin bar and the formatted value: a comparison between units drawn with plain elements (no chart
 * library). The bar repeats the number, it never replaces it. Bars start at the reading start (right in Hebrew).
 */
export function BarList({ items, label, className, tone = "teal" }: BarListProps) {
  const max = Math.max(0, ...items.map((item) => item.value));
  return (
    <ul aria-label={label} className={cx("space-y-3", className)}>
      {items.map((item) => (
        <li key={item.id}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-ink">
              <bdi>{item.label}</bdi>
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-ink">{item.display}</span>
          </div>
          <div aria-hidden="true" className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-sunken">
            {max > 0 && item.value > 0 ? <div className={cx("h-full rounded-full", tones[tone])} style={{ width: `${Math.max(2, (item.value / max) * 100)}%` }} /> : null}
          </div>
          {item.note ? <p className="mt-1 text-xs text-ink-muted">{item.note}</p> : null}
        </li>
      ))}
    </ul>
  );
}
