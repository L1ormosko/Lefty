import { SearchIcon } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";

/**
 * The top-bar search. A plain GET form to the jobs list (`/jobs?q=`), which searches by title or
 * `#number` through `listJobs`, so it needs no script and the results page is bookmarkable.
 * Shown only to people who can see the jobs list. Customers get their own search when that screen exists.
 */
export function GlobalSearch({ t, defaultValue }: { t: TranslateFn; defaultValue?: string }) {
  return (
    <form role="search" action="/jobs" className="relative w-full max-w-md">
      <label htmlFor="global-search" className="sr-only">
        {t("SHELL.SEARCH_LABEL")}
      </label>
      <SearchIcon className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-subtle" />
      <input
        id="global-search"
        name="q"
        type="search"
        defaultValue={defaultValue}
        placeholder={t("SHELL.SEARCH_PLACEHOLDER")}
        className="h-9 w-full rounded-lg border border-line-strong bg-surface-subtle pe-3 ps-9 text-sm text-ink placeholder:text-ink-subtle hover:border-ink-subtle focus-visible:border-brand-600 focus-visible:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600/30"
      />
    </form>
  );
}
