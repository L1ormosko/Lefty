import type { ReactNode } from "react";
import { cx } from "./cx";

export type BadgeVariant = "neutral" | "brand" | "outline" | "success" | "warning" | "danger";

const variants: Record<BadgeVariant, string> = {
  neutral: "bg-surface-sunken text-ink-muted",
  brand: "bg-brand-50 text-brand-700",
  outline: "border border-line bg-surface text-ink-muted",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
};

export interface BadgeProps {
  /** Already-translated text (or a number). For a STATUS use `StatusBadge`, which adds the icon. */
  children: ReactNode;
  variant?: BadgeVariant;
  icon?: ReactNode;
  className?: string;
}

/** Small label for facts that are not a status: a priority, a count, a tag ("Urgent", "3"). */
export function Badge({ children, variant = "neutral", icon, className }: BadgeProps) {
  return (
    <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", variants[variant], className)}>
      {icon}
      {children}
    </span>
  );
}
