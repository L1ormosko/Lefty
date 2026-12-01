import { CheckCircleIcon, EmptyState, cx } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import { formatClock, pluralForm } from "../../../_lib/format";
import { startOf } from "../../../_lib/job-rows";
import type { HomeData } from "../../_lib/home-data";

interface WaitingItem {
  key: string;
  /** Colour of the leading bar: coral = a problem now, sun = work to hand out, teal = a decision or a call. */
  tone: "coral" | "sun" | "teal";
  title: string;
  /** Facts under the title; names and addresses are isolated (often left-to-right inside a Hebrew line). */
  meta: Array<string | null>;
  href?: string;
  actionLabel?: string;
}

const barTone = { coral: "bg-coral", sun: "bg-sun", teal: "bg-teal" };

/** In order of urgency: late arrivals, work without a technician (one line for all of it), recovery calls, approvals. */
function buildItems(data: HomeData, t: TranslateFn, locale: string, timeZone: string, canDispatch: boolean): WaitingItem[] {
  const items: WaitingItem[] = [];
  for (const { job, minutes } of data.late.slice(0, 3)) {
    items.push({
      key: `late-${job.id}`,
      tone: "coral",
      title: t("HOME.WAITING_LATE", { number: String(job.number ?? "—"), minutes }),
      meta: [job.assigneeNames.join(", ") || null, job.customerName, job.address?.city ?? null],
      href: `/jobs?job=${job.id}`,
      actionLabel: t("HOME.ACTION_OPEN"),
    });
  }
  if (data.unassigned.length > 0) {
    const count = data.unassigned.length;
    const cities = [...new Set(data.unassigned.map((job) => job.address?.city).filter((city): city is string => Boolean(city)))].slice(0, 3);
    const first = data.unassigned.map(startOf).find((start): start is Date => start !== null);
    items.push({
      key: "unassigned",
      tone: "sun",
      title: t(`HOME.WAITING_UNASSIGNED_${pluralForm(count, locale)}`, { count }),
      meta: [first ? t("HOME.WAITING_FIRST_AT", { time: formatClock(first, locale, timeZone) }) : null, cities.join(", ") || null],
      href: canDispatch ? "/dispatch" : "/jobs?view=unassigned",
      actionLabel: t(canDispatch ? "HOME.ACTION_ASSIGN" : "HOME.ACTION_OPEN"),
    });
  }
  for (const recoveryCase of (data.openRecoveryCases ?? []).slice(0, 2)) {
    const recommendation = typeof recoveryCase.recommendation === "string" ? recoveryCase.recommendation.toUpperCase() : null;
    items.push({
      key: `case-${String(recoveryCase.id)}`,
      tone: "teal",
      title: t("HOME.RECOVERY_CASE", { number: String(recoveryCase.number ?? "") }),
      meta: [recommendation ? t(`RECOVERY.RECOMMENDATION.${recommendation}`) : null, t(`RECOVERY.STATUS.${String(recoveryCase.status)}`)],
      // The viewer listed this case, so they may open it (UI wave 2a: the recovery workspace exists).
      href: `/recovery?case=${String(recoveryCase.id)}`,
      actionLabel: t("HOME.ACTION_OPEN"),
    });
  }
  const approvals = [...(data.approvalsWaiting ?? []), ...(data.myPendingRequests ?? [])];
  for (const request of approvals.slice(0, 2)) {
    const mine = (data.myPendingRequests ?? []).includes(request);
    items.push({
      key: `approval-${String(request.id)}`,
      tone: "teal",
      title: t(`APPROVAL.SUBJECT.${String(request.subjectType)}`),
      meta: [mine ? t("HOME.APPROVAL_YOURS") : t("HOME.APPROVAL_FOR_YOU"), typeof request.reason === "string" ? request.reason : null],
    });
  }
  return items.slice(0, 7);
}

/** "Waiting for you": the few things that need the manager now, each with its next step. */
export function WaitingList({ data, t, locale, timeZone, canDispatch }: { data: HomeData; t: TranslateFn; locale: string; timeZone: string; canDispatch: boolean }) {
  const items = buildItems(data, t, locale, timeZone, canDispatch);
  return (
    <section aria-labelledby="waiting-title" className="rounded-panel border border-line bg-surface">
      <header className="flex items-baseline justify-between gap-3 px-5 pb-3 pt-4">
        <h2 id="waiting-title" className="text-base font-semibold text-ink">
          {t("HOME.ATTENTION_TITLE")}
        </h2>
        {items.length > 0 ? <span className="text-sm text-ink-muted">{items.length}</span> : null}
      </header>
      {items.length === 0 ? (
        <EmptyState icon={<CheckCircleIcon width={22} height={22} />} title={t("HOME.ATTENTION_EMPTY_TITLE")} description={t("HOME.ATTENTION_EMPTY_DESCRIPTION")} />
      ) : (
        <ul className="space-y-2 px-3 pb-3">
          {items.map((item) => (
            <li key={item.key} className="flex items-stretch gap-3 rounded-lg bg-surface-subtle px-3 py-2.5">
              <span aria-hidden="true" className={cx("w-1 shrink-0 rounded-full", barTone[item.tone])} />
              <div className="min-w-0 flex-1">
                <p dir="auto" className="truncate text-sm font-medium text-ink rtl:text-right">
                  {item.title}
                </p>
                <p className="mt-0.5 truncate text-xs text-ink-muted">
                  {item.meta
                    .filter((part): part is string => Boolean(part))
                    .map((part, index) => (
                      <span key={index}>
                        {index > 0 ? " · " : null}
                        <bdi>{part}</bdi>
                      </span>
                    ))}
                </p>
              </div>
              {item.href ? (
                <a href={item.href} className="self-center rounded-full px-2.5 py-1 text-sm font-semibold text-teal-700 hover:bg-teal-50">
                  {item.actionLabel}
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
