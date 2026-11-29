import { AlertTriangleIcon, Avatar, Badge, Card, CheckIcon, InfoIcon, SparkIcon, TextInput } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import { ActionDialog } from "../../admin/_components/ActionDialog";
import { AdminField } from "../../admin/_components/AdminField";
import { assignJobAction } from "../../jobs/actions";
import { approveRecommendationAction, chooseOtherCandidateAction, generateRecommendationAction } from "../actions";
import type { SelectedJob } from "../_lib/board-data";

/**
 * "Who should take it?" for the selected job. In assisted mode the dispatch engine's ranking with every reason in plain
 * words (§5.5: the reason of every recommendation is shown); approving the top candidate or choosing another is one click
 * plus a confirmation. In manual mode (or before a recommendation exists) the eligible technicians, unranked.
 */
export function RecommendationPanel({ selected, names, t }: { selected: SelectedJob; names: Map<string, string>; t: TranslateFn }) {
  const { job, recommendation } = selected;
  const common = { cancelLabel: t("COMMON.CANCEL"), closeLabel: t("COMMON.CLOSE") };
  const assisted = selected.mode === "AI_ASSISTED";
  const jobLabel = `#${job.number ?? "—"} · ${job.title ?? t("JOBS.UNTITLED")}`;

  return (
    <Card
      title={t("DISPATCH_BOARD.RECOMMENDATION_TITLE")}
      description={jobLabel}
      action={
        assisted ? (
          <ActionDialog {...common} triggerLabel={t(recommendation ? "DISPATCH_BOARD.RECOMMEND_AGAIN" : "DISPATCH.ACTION.GENERATE")} title={t("DISPATCH.ACTION.GENERATE")} description={t("DISPATCH_BOARD.GENERATE_HINT")} submitLabel={t("DISPATCH.ACTION.GENERATE")} action={generateRecommendationAction}>
            <input type="hidden" name="jobId" value={job.id} />
          </ActionDialog>
        ) : null
      }
    >
      {assisted && recommendation ? (
        recommendation.candidates.length === 0 ? (
          <p className="flex gap-2 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">
            <AlertTriangleIcon className="mt-0.5 shrink-0" />
            {t("DISPATCH.NO_ELIGIBLE")}
          </p>
        ) : (
          <ol className="space-y-3">
            {recommendation.candidates.slice(0, 3).map((candidate, index) => {
              const name = names.get(candidate.employeeId) ?? t("ADMIN.HIDDEN_FIELD");
              const top = index === 0;
              return (
                <li key={candidate.employeeId} className={top ? "rounded-xl border-2 border-brand-200 bg-brand-50/40 p-4" : "rounded-xl border border-line p-4"}>
                  <div className="flex items-center gap-3">
                    <Avatar name={name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">{name}</p>
                      <p className="text-xs text-ink-muted">{t("DISPATCH_BOARD.RANK_SCORE", { rank: candidate.rank, score: candidate.score })}</p>
                    </div>
                    {top ? <Badge variant="brand" icon={<SparkIcon width={12} height={12} />}>{t("DISPATCH_BOARD.BEST_MATCH")}</Badge> : null}
                  </div>
                  <ul className="mt-3 space-y-1.5">
                    {candidate.factors.map((factor) => (
                      <li key={factor.key} className="flex items-start gap-2 text-sm text-ink">
                        <CheckIcon className="mt-0.5 shrink-0 text-success" />
                        <span>
                          <span className="font-medium">{t(`DISPATCH.FACTOR_NAME.${factor.key}`)}:</span> {t(factor.explanationKey, factor.explanationParams)}
                        </span>
                      </li>
                    ))}
                    {candidate.conflicts.map((conflict) => (
                      <li key={conflict.code} className="flex items-start gap-2 text-sm text-warning">
                        <AlertTriangleIcon className="mt-0.5 shrink-0" />
                        <span>{t(conflict.messageKey)}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-3">
                    {top ? (
                      <ActionDialog {...common} triggerVariant="primary" triggerLabel={t("DISPATCH_BOARD.ASSIGN_NAME", { name })} title={t("DISPATCH_BOARD.CONFIRM_TITLE", { name })} description={t("DISPATCH_BOARD.CONFIRM_DESCRIPTION", { job: jobLabel })} submitLabel={t("JOBS.ASSIGN")} action={approveRecommendationAction}>
                        <input type="hidden" name="recommendationId" value={recommendation.id} />
                      </ActionDialog>
                    ) : (
                      <ActionDialog {...common} triggerLabel={t("DISPATCH_BOARD.ASSIGN_NAME", { name })} title={t("DISPATCH_BOARD.CONFIRM_TITLE", { name })} description={t("DISPATCH_BOARD.CONFIRM_OTHER_DESCRIPTION")} submitLabel={t("JOBS.ASSIGN")} action={chooseOtherCandidateAction}>
                        <input type="hidden" name="recommendationId" value={recommendation.id} />
                        <input type="hidden" name="employeeId" value={candidate.employeeId} />
                        <AdminField label={t("JOBS.REASON")} htmlFor={`why-${candidate.employeeId}`} required>
                          <TextInput id={`why-${candidate.employeeId}`} name="reason" required maxLength={500} />
                        </AdminField>
                      </ActionDialog>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )
      ) : (
        <div className="space-y-3">
          {assisted ? <p className="text-sm text-ink-muted">{t("DISPATCH_BOARD.NO_RECOMMENDATION_YET")}</p> : null}
          {selected.eligible.length === 0 ? (
            <p className="flex gap-2 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">
              <AlertTriangleIcon className="mt-0.5 shrink-0" />
              {t("JOBS.NO_ELIGIBLE")}
            </p>
          ) : (
            <>
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-subtle">{t("DISPATCH.ELIGIBLE_NOW")}</p>
              <ul className="divide-y divide-line rounded-xl border border-line">
                {selected.eligible.slice(0, 6).map((entry) => (
                  <li key={entry.id} className="flex items-center gap-3 px-3 py-2.5">
                    <Avatar name={entry.name} size="sm" />
                    <span className="min-w-0 flex-1 truncate text-sm text-ink">{entry.name}</span>
                    <ActionDialog {...common} triggerLabel={t("JOBS.ASSIGN")} title={t("DISPATCH_BOARD.CONFIRM_TITLE", { name: entry.name })} description={t("DISPATCH_BOARD.CONFIRM_DESCRIPTION", { job: jobLabel })} submitLabel={t("JOBS.ASSIGN")} action={assignJobAction}>
                      <input type="hidden" name="jobId" value={job.id} />
                      <input type="hidden" name="employeeId" value={entry.id} />
                      <input type="hidden" name="expectedAssignmentId" value={job.activeAssignmentId ?? "none"} />
                    </ActionDialog>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
      <p className="mt-4 flex items-start gap-2 text-xs text-ink-muted">
        <InfoIcon className="mt-0.5 shrink-0" />
        {t("DISPATCH.STRAIGHT_LINE_ESTIMATE")}
        {selected.blockedCount > 0 ? ` · ${t("DISPATCH_BOARD.BLOCKED_COUNT", { count: selected.blockedCount })}` : ""}
      </p>
    </Card>
  );
}
