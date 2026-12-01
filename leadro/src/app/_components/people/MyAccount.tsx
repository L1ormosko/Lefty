import type { ReactNode } from "react";
import { Card, EmptyState, TextInput, cx } from "@/components/ui";
import type { MessageKey, TranslateFn } from "@/lib/i18n";
import { localIsoDate } from "@/lib/zoned-time";
import { listOwnSharedCoachingRecords } from "@/server/coaching";
import type { Actor } from "@/server/core";
import { listOwnDataChallenges } from "@/server/data-challenges";
import { listOwnCurrentValues } from "@/server/performance";
import { listOwnQualifications } from "@/server/qualifications";
import { listOwnAssignments, listOwnRecords } from "@/server/training";
import { raiseChallengeAction } from "../../_actions/me";
import { formatRelativeTime } from "../../_lib/format";
import { ActionDialog } from "../../(app)/admin/_components/ActionDialog";
import { AdminField } from "../../(app)/admin/_components/AdminField";
import { MetricGroups, type MetricEntry } from "./MetricGroups";
import { CompensationNote, ExpiryPill, PeopleStatusPill, formatCalendarDate } from "./PeopleBits";

type TargetType = "PERFORMANCE_METRIC_VALUE" | "TRAINING_RECORD" | "COACHING_RECORD" | "EMPLOYEE_QUALIFICATION";

/** "This is not right" on one of the person's own records: a short statement goes to HR (the service checks ownership). */
function ChallengeButton({ targetType, targetId, t }: { targetType: TargetType; targetId: string; t: TranslateFn }) {
  return (
    <ActionDialog triggerVariant="link" triggerLabel={t("ME.CHALLENGE")} title={t("ME.CHALLENGE_TITLE")} description={t("ME.CHALLENGE_HINT")} submitLabel={t("ME.CHALLENGE_SEND")} cancelLabel={t("COMMON.CANCEL")} closeLabel={t("COMMON.CLOSE")} action={raiseChallengeAction}>
      <input type="hidden" name="targetType" value={targetType} />
      <input type="hidden" name="targetId" value={targetId} />
      <AdminField label={t("ME.CHALLENGE_STATEMENT")} htmlFor={`challenge-${targetId}`} required>
        <TextInput id={`challenge-${targetId}`} name="statement" required maxLength={4000} />
      </AdminField>
    </ActionDialog>
  );
}

function Section({ title, description, children, compact }: { title: string; description?: string; children: ReactNode; compact: boolean }) {
  return (
    <Card title={title} description={description} className={compact ? "rounded-panel" : undefined}>
      {children}
    </Card>
  );
}

/**
 * The employee's own account data (spec 5.11 self-service): published metrics with their evidence counts, training, credentials,
 * coaching notes their manager shared, and their challenges — each with "challenge this" — through the `/me` read models (no
 * module permission; the caller's own records only). Used by the field app's Account tab and the office "My account" page.
 */
export async function MyAccountSections({ actor, t, locale, timeZone, compact = false }: { actor: Actor; t: TranslateFn; locale: string; timeZone: string; compact?: boolean }) {
  if (!actor.employeeId) return null;
  const [values, assignments, records, qualifications, notes, challenges] = await Promise.all([
    listOwnCurrentValues(actor, { enoughDataOnly: false }),
    listOwnAssignments(actor, { limit: 20 }),
    listOwnRecords(actor, { limit: 20 }),
    listOwnQualifications(actor, { limit: 50 }),
    listOwnSharedCoachingRecords(actor, { limit: 10 }),
    listOwnDataChallenges(actor, { limit: 10 }),
  ]);
  const today = localIsoDate(Date.now(), timeZone);
  const metrics: MetricEntry[] = values.map((value) => ({
    id: String(value.id),
    kind: String(value.kind),
    dimension: String(value.dimension),
    jobTypeId: (value.jobTypeId as string | null) ?? null,
    jobCategory: (value.jobCategory as string | null) ?? null,
    numerator: Number(value.numerator),
    denominator: Number(value.denominator),
    sampleSize: Number(value.sampleSize),
    enoughData: Boolean(value.enoughData),
    evidenceCount: typeof value.evidenceCount === "number" ? value.evidenceCount : null,
    periodStart: String(value.periodStart),
    periodEnd: String(value.periodEnd),
    numeratorKind: String(value.numeratorKind),
  }));
  const credentials = qualifications.data.filter((row) => row.kind !== "SKILL");
  const openAssignments = assignments.data.filter((row) => row.status === "ASSIGNED" || row.status === "IN_PROGRESS");
  const row = "flex items-start justify-between gap-3 border-t border-line py-3 first:border-t-0";

  return (
    <div className={cx("space-y-5", compact ? undefined : "")}>
      <section aria-labelledby="my-metrics" className="space-y-3">
        <div>
          <h2 id="my-metrics" className="text-base font-semibold text-ink">{t("ME.METRICS")}</h2>
          <p className="mt-0.5 text-sm text-ink-muted">{t("ME.METRICS_HINT")}</p>
        </div>
        {metrics.length > 0 ? (
          <MetricGroups
            entries={metrics}
            t={t}
            locale={locale}
            action={(entry) => (values.find((value) => String(value.id) === entry.id)?.definitionStatus === "PUBLISHED" ? <ChallengeButton targetType="PERFORMANCE_METRIC_VALUE" targetId={entry.id} t={t} /> : null)}
          />
        ) : (
          <Card>
            <EmptyState title={t("ME.NO_METRICS_TITLE")} description={t("ME.NO_METRICS_DESCRIPTION")} />
          </Card>
        )}
      </section>

      <div className={compact ? "space-y-5" : "grid gap-5 lg:grid-cols-2"}>
        <Section title={t("ME.TRAINING")} compact={compact}>
          {openAssignments.length === 0 && records.data.length === 0 ? (
            <p className="text-sm text-ink-muted">{t("ME.TRAINING_EMPTY")}</p>
          ) : (
            <ul>
              {openAssignments.map((assignment) => (
                <li key={assignment.id} className={row}>
                  <span className="min-w-0">
                    <span dir="auto" className="block font-medium text-ink">{assignment.course.name}</span>
                    <span className={cx("block text-xs", assignment.overdue ? "font-medium text-coral-ink" : "text-ink-muted")}>
                      {assignment.dueDate ? t("ME.DUE_ON", { date: formatCalendarDate(assignment.dueDate, locale) }) : t("PEOPLE.NO_DUE_DATE")}
                    </span>
                  </span>
                  <PeopleStatusPill status={assignment.status} prefix="TRAINING.ASSIGNMENT_STATUS" t={t} />
                </li>
              ))}
              {records.data.map((record) => (
                <li key={record.id} className={row}>
                  <span className="min-w-0">
                    <span dir="auto" className="block font-medium text-ink">{record.course.name}</span>
                    <span className="block text-xs text-ink-muted">{t("ME.COMPLETED_ON", { date: formatCalendarDate(record.completedAt, locale) })}</span>
                    <span className="mt-1.5 block">
                      <ChallengeButton targetType="TRAINING_RECORD" targetId={record.id} t={t} />
                    </span>
                  </span>
                  <span className="flex flex-col items-end gap-1.5">
                    <PeopleStatusPill status={record.status} prefix="TRAINING.RECORD_STATUS" t={t} />
                    <ExpiryPill expiresAt={record.expiresAt} today={today} t={t} locale={locale} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title={t("ME.CERTIFICATIONS")} compact={compact}>
          {credentials.length === 0 ? (
            <p className="text-sm text-ink-muted">{t("ME.CERTIFICATIONS_EMPTY")}</p>
          ) : (
            <ul>
              {credentials.map((credential) => (
                <li key={credential.id} className={row}>
                  <span className="min-w-0">
                    <span dir="auto" className="block font-medium text-ink">{credential.certification?.name ?? t("PEOPLE.NAME_NOT_VISIBLE")}</span>
                    <span className="block text-xs text-ink-muted first-letter:uppercase">{t(`QUALIFICATION.KIND.${credential.kind}` as MessageKey)}</span>
                  </span>
                  <ExpiryPill expiresAt={credential.expiresAt} today={today} t={t} locale={locale} />
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title={t("ME.COACHING")} description={t("ME.COACHING_HINT")} compact={compact}>
          {notes.data.length === 0 ? (
            <p className="text-sm text-ink-muted">{t("ME.COACHING_EMPTY")}</p>
          ) : (
            <ul className="space-y-4">
              {notes.data.map((note) => (
                <li key={note.id} className="border-s-2 border-teal-200 ps-3">
                  <p dir="auto" className="text-sm text-ink rtl:text-right">{note.body}</p>
                  <p className="mt-1 text-xs text-ink-muted">{formatRelativeTime(note.occurredAt, locale, timeZone)}</p>
                  <div className="mt-1.5">
                    <ChallengeButton targetType="COACHING_RECORD" targetId={note.id} t={t} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title={t("ME.CHALLENGES")} description={t("ME.CHALLENGES_HINT")} compact={compact}>
          {challenges.data.length === 0 ? (
            <p className="text-sm text-ink-muted">{t("ME.CHALLENGES_EMPTY")}</p>
          ) : (
            <ul>
              {challenges.data.map((challenge) => (
                <li key={challenge.id} className={row}>
                  <span className="min-w-0">
                    <span className="block text-xs font-medium text-ink-muted">{t(`DATA_CHALLENGE.TARGET.${challenge.targetType}` as MessageKey)}</span>
                    <span dir="auto" className="block text-sm text-ink">{challenge.statement}</span>
                    {challenge.resolution ? <span dir="auto" className="mt-1 block text-xs text-ink-muted">{challenge.resolution}</span> : null}
                  </span>
                  <PeopleStatusPill status={challenge.status} prefix="DATA_CHALLENGE.STATUS" t={t} />
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
      <CompensationNote t={t} />
    </div>
  );
}
