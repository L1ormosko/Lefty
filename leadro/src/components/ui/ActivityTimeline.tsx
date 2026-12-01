import type { ReactNode } from "react";
import { cx } from "./cx";

export type ActivityTone = "teal" | "sun" | "coral" | "idle";

export interface ActivityEntry {
  id: string;
  /** Already-translated summary ("Contact attempt · Phone · No answer"). */
  title: string;
  /** Who did it (display name, already resolved; "Automatically" for the system). */
  actor: string;
  /** Locale-formatted time text. */
  timestampLabel: string;
  /** Machine-readable ISO time for the <time> element. */
  timestampIso: string;
  /** Free text a person wrote (shown as entered, direction auto). */
  body?: string | null;
  /** Colour of the dot: teal = a contact, sun = still going on, coral = a problem, idle = a status change. */
  tone?: ActivityTone;
  /** A pill next to the title (e.g. "In progress"). */
  badge?: ReactNode;
  /** A small action under the entry (e.g. "Finish attempt"). */
  action?: ReactNode;
}

export interface ActivityTimelineProps {
  /** Accessible name of the list. */
  label: string;
  entries: ActivityEntry[];
}

const dot: Record<ActivityTone, string> = {
  teal: "bg-teal",
  sun: "bg-sun",
  coral: "bg-coral",
  idle: "bg-line-strong",
};

/**
 * What happened to a lead or a recovery case, newest first: contact attempts, notes and status changes in one line of
 * events. The dot colour only repeats what the title says; free text keeps its own direction (`dir="auto"`).
 */
export function ActivityTimeline({ label, entries }: ActivityTimelineProps) {
  return (
    <ol aria-label={label} className="relative space-y-4 border-s-2 border-line ps-5">
      {entries.map((entry) => (
        <li key={entry.id} className="relative">
          <span aria-hidden="true" className={cx("absolute -start-[1.65rem] top-1 h-3 w-3 rounded-full border-2 border-surface", dot[entry.tone ?? "idle"])} />
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
            <span>{entry.title}</span>
            {entry.badge}
          </p>
          <p className="text-xs text-ink-muted">
            <bdi>{entry.actor}</bdi> · <time dateTime={entry.timestampIso}>{entry.timestampLabel}</time>
          </p>
          {entry.body ? (
            <p dir="auto" className="mt-1.5 whitespace-pre-line rounded-lg bg-surface-subtle px-3 py-2 text-sm text-ink rtl:text-right">
              {entry.body}
            </p>
          ) : null}
          {entry.action ? <div className="mt-1.5">{entry.action}</div> : null}
        </li>
      ))}
    </ol>
  );
}
