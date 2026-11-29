import { cx } from "./cx";

/** First letters of up to two words; decorative, the full name is always rendered or read too. */
export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => Array.from(word)[0]?.toUpperCase() ?? "")
    .join("");
}

// Soft backgrounds with dark text (all ≥ 4.5:1); picked from the name so a person keeps their colour.
const PALETTE = [
  "bg-brand-100 text-brand-800",
  "bg-success-soft text-success",
  "bg-warning-soft text-warning",
  "bg-neutral-soft text-neutral",
  "bg-info-soft text-info",
];

function paletteIndex(name: string): number {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  return hash % PALETTE.length;
}

export interface AvatarProps {
  name: string;
  size?: "sm" | "md" | "lg";
  /**
   * When true the initials are announced as the name (`role="img"`). Default false: the avatar
   * sits next to the visible name, so it is hidden from assistive tech.
   */
  labelled?: boolean;
  className?: string;
}

const sizes = { sm: "h-7 w-7 text-[11px]", md: "h-9 w-9 text-xs", lg: "h-12 w-12 text-sm" };

/** Initials in a circle. No photos yet (no storage provider is configured). */
export function Avatar({ name, size = "md", labelled = false, className }: AvatarProps) {
  return (
    <span
      {...(labelled ? { role: "img", "aria-label": name } : { "aria-hidden": true })}
      className={cx("inline-flex shrink-0 items-center justify-center rounded-full font-semibold", sizes[size], PALETTE[paletteIndex(name)], className)}
    >
      {initialsOf(name)}
    </span>
  );
}
