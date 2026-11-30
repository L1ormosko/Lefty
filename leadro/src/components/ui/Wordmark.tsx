import { cx } from "./cx";

/** The product name as it is written in the wordmark: lower case, never translated. */
export const BRAND_NAME = "leadro";

export interface SunMarkProps {
  size?: number;
  className?: string;
}

/**
 * The sun mark: a sun-yellow disc with one squared corner (bottom-start), the same shape as the favicon (`app/icon.svg`).
 * Decorative; the wordmark next to it carries the name.
 */
export function SunMark({ size = 22, className }: SunMarkProps) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} className={cx("shrink-0", className)}>
      <path d="M12 1a11 11 0 0 1 0 22H5a4 4 0 0 1-4-4v-7A11 11 0 0 1 12 1z" fill="#ffc93c" />
    </svg>
  );
}

export interface WordmarkProps {
  /** `light` on the deep-teal bar (white letters), `dark` on white surfaces (deep-teal letters). */
  tone?: "light" | "dark";
  /** Height in px; the width follows (about 3.8 × height). */
  height?: number;
  className?: string;
}

/**
 * "leadro" + the sun mark, drawn as one inline SVG (no image request, crisp at any size). The word is fixed to a known
 * width (`textLength`) so the mark never collides with it, whatever font finished loading. Always left-to-right, also on
 * Hebrew pages: it is a logo, not a sentence. Exposed to assistive tech as one image named "leadro".
 */
export function Wordmark({ tone = "light", height = 26, className }: WordmarkProps) {
  const ink = tone === "light" ? "#ffffff" : "#0e3b43";
  return (
    <svg role="img" aria-label={BRAND_NAME} viewBox="0 0 100 26" height={height} width={(height * 100) / 26} className={cx("shrink-0", className)} direction="ltr">
      <path d="M12 2a11 11 0 0 1 0 22H5a4 4 0 0 1-4-4v-7A11 11 0 0 1 12 2z" fill="#ffc93c" />
      <text x="29" y="20" fill={ink} fontFamily="var(--font-rubik), Rubik, system-ui, sans-serif" fontWeight={800} fontSize="21" textLength="70" lengthAdjust="spacingAndGlyphs" letterSpacing="-0.4">
        {BRAND_NAME}
      </text>
    </svg>
  );
}
