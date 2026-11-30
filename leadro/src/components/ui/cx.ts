/** Joins class names, skipping falsy values. Tiny stand-in for the `clsx` package. */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/** Shared visible keyboard-focus style (spec §23.4). Use on every interactive element. */
export const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2";

/** Shared look for text-like form controls. */
export const controlClasses =
  "block w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink " +
  "placeholder:text-ink-subtle hover:border-ink-subtle disabled:bg-surface-sunken disabled:text-ink-muted " +
  "aria-[invalid=true]:border-danger aria-[invalid=true]:border-2 " +
  focusRing;

/**
 * `primary` is THE one main action of a screen: sun yellow with deep-teal text (7.9:1). `secondary` is a white button with
 * a border, `ghost` a text button, `danger` a destructive confirm, `onDark` a quiet button on the deep-teal bar.
 */
export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "onDark";
export type ButtonSize = "sm" | "md" | "lg";

const buttonBase =
  "inline-flex items-center justify-center gap-2 rounded-full font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60";

const variantClasses: Record<ButtonVariant, string> = {
  primary: "bg-sun font-semibold text-deep hover:bg-sun-600",
  secondary: "border border-line-strong/60 bg-surface text-ink hover:border-line-strong hover:bg-surface-subtle",
  ghost: "text-ink-muted hover:bg-surface-sunken hover:text-ink",
  danger: "bg-danger font-semibold text-ink-inverse hover:bg-coral-700",
  onDark: "text-white hover:bg-white/10",
};

/** sm = 32 px, md = 40 px, lg = 56 px (touch target for the technician screens, ≥ 44 px). */
const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-8 px-3.5 text-xs",
  md: "h-10 px-5 text-sm",
  lg: "h-14 px-6 text-base",
};

/** Class string of a button (or a link styled as one). */
export function buttonClass(variant: ButtonVariant = "secondary", size: ButtonSize = "md"): string {
  return cx(buttonBase, variantClasses[variant], sizeClasses[size], focusRing);
}

/** Shared look for buttons; `primary` is the single main action of a screen (spec §24.3). */
export const buttonClasses = {
  primary: buttonClass("primary"),
  secondary: buttonClass("secondary"),
  ghost: buttonClass("ghost"),
  danger: buttonClass("danger"),
  onDark: buttonClass("onDark"),
} as const;
