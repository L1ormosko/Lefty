"use client";

import { useId, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Select, cx, focusRing, type SelectOption } from "@/components/ui";
import { changeLocaleAction } from "../_actions/locale";

export interface LanguageSwitcherProps {
  /** Translated "Language" label (visually hidden but read by assistive tech). */
  label: string;
  currentLocale: string;
  /** One option per supported locale, labelled with its translated name. */
  options: SelectOption[];
  /** `onDark` draws a quiet pill for the deep-teal top bar; the default is a regular form control. */
  tone?: "light" | "onDark";
}

/**
 * Language picker for the auth pages and the top bar. Picking a language calls the server action
 * (which remembers it, and saves it on the user when signed in) and re-renders the page in place.
 */
export function LanguageSwitcher({ label, currentLocale, options, tone = "light" }: LanguageSwitcherProps) {
  const id = useId();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const change = (locale: string) =>
    startTransition(async () => {
      if (await changeLocaleAction(locale)) router.refresh();
    });

  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      {tone === "onDark" ? (
        <select
          id={id}
          value={currentLocale}
          disabled={isPending}
          onChange={(event) => change(event.target.value)}
          className={cx("h-9 cursor-pointer rounded-full border border-white/20 bg-transparent pe-8 ps-3.5 text-sm text-white hover:bg-white/10 focus-visible:ring-offset-deep disabled:opacity-60", focusRing)}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value} className="text-ink">
              {option.label}
            </option>
          ))}
        </select>
      ) : (
        <Select id={id} value={currentLocale} options={options} disabled={isPending} className="h-9 w-auto py-1" onChange={(event) => change(event.target.value)} />
      )}
    </div>
  );
}
