import type { ReactNode } from "react";
import { cx } from "./cx";

/**
 * Where a piece of work stands, in the identity's four colours: `done` (green), `field` (sun: on the way, on site,
 * working), `problem` (coral: late, failed, waiting for a technician), `planned` (teal tint: booked, a technician is on it),
 * `idle` (grey: nothing happening yet / closed without result).
 */
export type PillTone = "done" | "field" | "problem" | "planned" | "idle";

const tones: Record<PillTone, string> = {
  done: "bg-success-soft text-success",
  field: "bg-sun-soft text-sun-ink",
  problem: "bg-coral-soft text-coral-ink",
  planned: "bg-teal-50 text-teal-700",
  idle: "bg-surface-sunken text-ink-muted",
};

export interface PillProps {
  tone: PillTone;
  /** Already-translated word(s) ("Done", "25 min late"). The word carries the meaning; the colour only repeats it. */
  children: ReactNode;
  className?: string;
}

/** A status word in a soft, fully rounded pill. Pass the word: colour is never the only signal. */
export function Pill({ tone, children, className }: PillProps) {
  return (
    <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold leading-none", tones[tone], className)}>
      {children}
    </span>
  );
}
