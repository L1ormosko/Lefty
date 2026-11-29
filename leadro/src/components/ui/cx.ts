/** Joins class names, skipping falsy values. Tiny stand-in for the `clsx` package. */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/** Shared visible keyboard-focus style (spec §23.4). Use on every interactive element. */
export const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2";

/** Shared look for text-like form controls. */
export const controlClasses =
  "block w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink shadow-sm " +
  "placeholder:text-ink-subtle hover:border-ink-subtle disabled:bg-surface-sunken disabled:text-ink-muted " +
  "aria-[invalid=true]:border-danger aria-[invalid=true]:border-2 " +
  focusRing;

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const buttonBase =
  "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60";

const variantClasses: Record<ButtonVariant, string> = {
  primary: "bg-brand-600 text-ink-inverse shadow-sm hover:bg-brand-700",
  secondary: "border border-neutral-line bg-surface text-ink shadow-sm hover:bg-surface-subtle hover:border-line-strong",
  ghost: "text-ink-muted hover:bg-surface-sunken hover:text-ink",
  danger: "bg-danger text-ink-inverse shadow-sm hover:opacity-90",
};

/** sm = 32 px, md = 36 px, lg = 48 px (touch target for the technician screens, ≥ 44 px). */
const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs",
  md: "h-9 px-4 text-sm",
  lg: "h-12 px-5 text-base",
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
} as const;
