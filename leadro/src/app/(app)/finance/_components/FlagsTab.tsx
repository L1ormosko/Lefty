import { TextInput } from "@/components/ui";
import type { MessageKey, TranslateFn } from "@/lib/i18n";
import { can } from "@/server/authz";
import type { Actor } from "@/server/core";
import { listReviewFlags } from "@/server/finance-adjustments";
import { formatRelativeTime } from "../../../_lib/format";
import { loadPeopleNames } from "../../../_lib/job-rows";
import { ListTable } from "../../_components/ListTable";
import { ActionDialog } from "../../admin/_components/ActionDialog";
import { AdminField } from "../../admin/_components/AdminField";
import { CursorPager } from "../../admin/_components/CursorPager";
import { assignFlagAction, resolveFlagAction } from "../actions";
import { anyJobVisible, loadJobLabels } from "../_lib/finance-data";
import { JobLabel, StatusPill, personName } from "./FinanceBits";

/** `job.reopened_after_posting` -> `FINANCE.REVIEW_FLAG.REASON.JOB.REOPENED_AFTER_POSTING`. */
const reasonKey = (code: string) => `FINANCE.REVIEW_FLAG.REASON.${code.toUpperCase()}` as MessageKey;

/**
 * Finance review flags (spec 11.7): money changes after the fact that a person should look at (a job reopened after posting,
 * a corrected outcome, a refund paid out...). Open ones first; take one, resolve it with a reason. `listReviewFlags`.
 */
export async function FlagsTab({ actor, t, locale, timeZone, cursor, state }: { actor: Actor; t: TranslateFn; locale: string; timeZone: string; cursor?: string; state?: string }) {
  const status = state === "resolved" ? "RESOLVED" : state === "assigned" ? "ASSIGNED" : state === "open" ? "OPEN" : undefined;
  const [page, people, mayEdit] = await Promise.all([listReviewFlags(actor, { limit: 25, cursor, status }), loadPeopleNames(actor), can(actor, "finance_reconciliation.edit")]);
  const labels = await loadJobLabels(actor, page.data.map((flag) => flag.jobId));
  const dialog = { cancelLabel: t("COMMON.CANCEL"), closeLabel: t("COMMON.CLOSE") };
  const filters = [
    { id: undefined, label: t("FINANCE_UI.ALL") },
    { id: "open", label: t("FINANCE.REVIEW_FLAG.STATUS.OPEN") },
    { id: "assigned", label: t("FINANCE.REVIEW_FLAG.STATUS.ASSIGNED") },
    { id: "resolved", label: t("FINANCE.REVIEW_FLAG.STATUS.RESOLVED") },
  ];

  return (
    <div className="space-y-4">
      <nav aria-label={t("FINANCE_UI.FILTER_STATUS")} className="flex flex-wrap gap-2 text-sm">
        {filters.map((filter) => {
          const current = (filter.id ?? null) === (state ?? null) || (!filter.id && !status);
          return (
            <a key={filter.label} href={`/finance?tab=flags${filter.id ? `&state=${filter.id}` : ""}`} aria-current={current ? "page" : undefined} className={current ? "rounded-full bg-deep px-3 py-1 font-semibold text-white" : "rounded-full border border-line bg-surface px-3 py-1 text-ink"}>
              {filter.label}
            </a>
          );
        })}
      </nav>
      <ListTable
        caption={t("FINANCE_UI.TAB_FLAGS")}
        rows={page.data}
        rowKey={(flag) => flag.id}
        isHot={(flag) => flag.status === "OPEN"}
        emptyTitle={t("FINANCE_UI.FLAGS_EMPTY_TITLE")}
        emptyDescription={t("FINANCE_UI.FLAGS_EMPTY_DESCRIPTION")}
        columns={[
          {
            key: "reason",
            header: t("FINANCE_UI.COL_PROBLEM"),
            cell: (flag) => {
              const text = t(reasonKey(flag.reasonCode));
              return (
                <span className="block max-w-md">
                  <span className="block font-medium text-ink">{text === reasonKey(flag.reasonCode) ? t("FINANCE_UI.FLAG_OTHER") : text}</span>
                  {flag.note ? <span dir="auto" className="block text-xs text-ink-muted">{flag.note}</span> : null}
                </span>
              );
            },
          },
          { key: "job", hidden: !anyJobVisible(labels), header: t("FINANCE_UI.COL_JOB"), cell: (flag) => (flag.jobId ? <JobLabel label={labels.get(flag.jobId)} t={t} /> : <span className="text-ink-muted">—</span>) },
          {
            key: "raised",
            header: t("FINANCE_UI.COL_RAISED"),
            cell: (flag) => (
              <span className="text-sm text-ink-muted">
                <bdi>{flag.raisedById ? personName(flag.raisedById, people.byUser, t) : t("FINANCE.LEDGER.SYSTEM_ACTOR")}</bdi>
                <span className="block text-xs">{formatRelativeTime(flag.raisedAt, locale, timeZone)}</span>
              </span>
            ),
          },
          { key: "owner", header: t("FINANCE_UI.COL_OWNER"), cell: (flag) => (flag.assignedToId ? <bdi>{personName(flag.assignedToId, people.byUser, t)}</bdi> : <span className="text-ink-muted">{t("FINANCE_UI.NOBODY_YET")}</span>) },
          { key: "status", header: t("FINANCE_UI.COL_STATUS"), cell: (flag) => <StatusPill status={flag.status} prefix="FINANCE.REVIEW_FLAG.STATUS" t={t} /> },
          {
            key: "actions",
            header: t("FINANCE_UI.COL_ACTIONS"),
            srOnly: true,
            cell: (flag) =>
              mayEdit.allowed && flag.status !== "RESOLVED" ? (
                <span className="flex flex-wrap justify-end gap-2">
                  {flag.assignedToId !== actor.userId ? (
                    <ActionDialog {...dialog} triggerLabel={t("FINANCE_UI.TAKE")} title={t("FINANCE_UI.TAKE_FLAG")} description={t("FINANCE_UI.TAKE_FLAG_HINT")} submitLabel={t("FINANCE_UI.TAKE")} action={assignFlagAction}>
                      <input type="hidden" name="flagId" value={flag.id} />
                    </ActionDialog>
                  ) : null}
                  <ActionDialog {...dialog} triggerLabel={t("FINANCE_UI.RESOLVE")} title={t("FINANCE_UI.RESOLVE_FLAG")} submitLabel={t("FINANCE_UI.RESOLVE")} action={resolveFlagAction}>
                    <input type="hidden" name="flagId" value={flag.id} />
                    <AdminField label={t("FINANCE_UI.REASON")} htmlFor={`flag-resolve-${flag.id}`} required>
                      <TextInput id={`flag-resolve-${flag.id}`} name="resolutionReason" required maxLength={2000} />
                    </AdminField>
                  </ActionDialog>
                </span>
              ) : flag.resolutionReason ? (
                <span dir="auto" className="block max-w-xs text-xs text-ink-muted">{flag.resolutionReason}</span>
              ) : null,
          },
        ]}
      />
      <CursorPager t={t} path="/finance" params={{ tab: "flags", state }} cursor={cursor} nextCursor={page.page.nextCursor} />
    </div>
  );
}
