import { SearchIcon, cx } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";

/**
 * The search pill. A plain GET form to the jobs list (`/jobs?q=`), which searches by title or
 * `#number` through `listJobs`, so it needs no script and the results page is bookmarkable.
 * Shown only to people who can see the jobs list. Customers get their own search when that screen exists.
 * `onDark` draws it for the deep-teal bar; the default is for a white panel (the mobile menu).
 */
export function GlobalSearch({ t, defaultValue, tone = "light", id = "global-search" }: { t: TranslateFn; defaultValue?: string; tone?: "light" | "onDark"; id?: string }) {
  return (
    <form role="search" action="/jobs" className="relative w-full">
      <label htmlFor={id} className="sr-only">
        {t("SHELL.SEARCH_LABEL")}
      </label>
      <SearchIcon className={cx("pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2", tone === "onDark" ? "text-deep-muted" : "text-ink-subtle")} />
      <input
        id={id}
        name="q"
        type="search"
        defaultValue={defaultValue}
        placeholder={t(tone === "onDark" ? "SHELL.SEARCH_SHORT" : "SHELL.SEARCH_PLACEHOLDER")}
        className={cx(
          "h-10 w-full rounded-full pe-4 ps-10 text-sm focus-visible:outline-none focus-visible:ring-2",
          tone === "onDark"
            ? "border border-transparent bg-white/10 text-white placeholder:text-deep-muted hover:bg-white/[0.14] focus-visible:bg-white/[0.16] focus-visible:ring-sun"
            : "border border-line-strong bg-surface text-ink placeholder:text-ink-subtle focus-visible:ring-teal",
        )}
      />
    </form>
  );
}
