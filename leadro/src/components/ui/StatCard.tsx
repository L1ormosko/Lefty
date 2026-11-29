import type { ReactNode } from "react";
import { cx, focusRing } from "./cx";

export type StatTone = "neutral" | "brand" | "success" | "warning" | "danger";

const iconTone: Record<StatTone, string> = {
  neutral: "bg-surface-sunken text-ink-muted",
  brand: "bg-brand-50 text-brand-700",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
};

export interface StatCardProps {
  /** Already-translated name of the number ("Jobs today"). */
  label: string;
  /** Already-formatted value ("12", "$4,200"). Pass `unavailable` text instead when there is none. */
  value: string;
  /** One short line of context ("3 in progress"). */
  hint?: string;
  icon?: ReactNode;
  /** Colours the icon chip only: the number itself always stays ink, so meaning never depends on colour. */
  tone?: StatTone;
  /** Makes the whole card a link to the list behind the number. */
  href?: string;
}

/** One headline number with its label. Used in rows on dashboards. */
export function StatCard({ label, value, hint, icon, tone = "neutral", href }: StatCardProps) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-ink-muted">{label}</p>
        {icon ? <span className={cx("flex h-8 w-8 items-center justify-center rounded-lg", iconTone[tone])}>{icon}</span> : null}
      </div>
      <p className="mt-3 text-3xl font-semibold tabular-nums text-ink">{value}</p>
      {hint ? <p className="mt-1 text-xs text-ink-muted">{hint}</p> : null}
    </>
  );
  const classes = "block rounded-xl border border-line bg-surface p-5 shadow-card";
  return href ? (
    <a href={href} className={cx(classes, "transition-shadow hover:shadow-raised", focusRing)}>
      {body}
    </a>
  ) : (
    <div className={classes}>{body}</div>
  );
}
