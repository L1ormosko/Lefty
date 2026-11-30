import { notFound } from "next/navigation";
import { CheckCircleIcon, ChevronIcon, NoteIcon, Select, cx } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import type { JobStatusValue } from "@/lib/job-lifecycle";
import { getJob } from "@/server/jobs";
import { listLostReasons, listLostReasonsQuerySchema } from "@/server/job-outcomes";
import { JobStatePill, TypeBar } from "../../../../_components/JobBadges";
import { formatClockRange, formatShortDate } from "../../../../_lib/format";
import { endOf, startOf, toJobRows } from "../../../../_lib/job-rows";
import { requireFullSession } from "../../../../_lib/page-context";
import { TechActionForm } from "../../../_components/TechActionForm";
import { NextStep } from "../../../_components/NextStep";
import { ContactButtons } from "../../../_components/TechJobCard";
import { addNoteAction, finishVisitAction } from "../../actions";

/** The four steps of a visit, as the technician sees them, and which job statuses mean each one is done. */
const STEPS = [
  { key: "ON_THE_WAY", doneAt: ["EN_ROUTE", "ARRIVED", "IN_PROGRESS", "COMPLETED", "AWAITING_REVIEW", "CLOSED"] },
  { key: "ARRIVED", doneAt: ["ARRIVED", "IN_PROGRESS", "COMPLETED", "AWAITING_REVIEW", "CLOSED"] },
  { key: "WORKING", doneAt: ["IN_PROGRESS", "COMPLETED", "AWAITING_REVIEW", "CLOSED"] },
  { key: "COMPLETE", doneAt: ["COMPLETED", "AWAITING_REVIEW", "CLOSED"] },
] as const;

/** Outcomes offered when finishing; the lost reason list appears for the two that need one (service rule §9.1). */
const FINISH_OUTCOMES = ["SOLD", "NOT_SOLD", "ADDITIONAL_APPROVAL_REQUIRED", "WORK_NOT_POSSIBLE"] as const;

function Stepper({ status, t }: { status: JobStatusValue | null; t: TranslateFn }) {
  return (
    <ol className="grid grid-cols-4 gap-1.5" aria-label={t("TECH.STEPS")}>
      {STEPS.map((step, index) => {
        const done = status !== null && (step.doneAt as readonly string[]).includes(status);
        const currentIndex = STEPS.findIndex((candidate) => !(status !== null && (candidate.doneAt as readonly string[]).includes(status)));
        const isNext = index === currentIndex;
        return (
          <li key={step.key} aria-current={isNext ? "step" : undefined} className="text-center">
            <span className={cx("block h-1.5 rounded-full", done ? "bg-teal-200" : isNext ? "bg-sun" : "bg-white/15")} />
            <span className={cx("mt-1.5 block text-[11px] font-medium leading-tight", done ? "text-teal-100" : isNext ? "font-semibold text-white" : "text-deep-muted")}>
              {done ? <CheckCircleIcon width={12} height={12} className="me-0.5 inline align-[-2px]" /> : null}
              {t(`TECH.STEP_${step.key}`)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * The technician's job screen (§5.10, §8): where and when, how to get there, and ONE big button for the next step
 * (on the way, arrived, start work, finish with the outcome). Notes can be added at any time. All steps are field
 * services called with the technician's own actor; the job must be theirs (else 404, the service decides).
 */
export default async function TechJobPage({ params }: { params: Promise<{ id: string }> }) {
  const { actor, t, locale, timeZone } = await requireFullSession();
  const { id } = await params;
  const raw = await getJob(actor, id).catch(() => null);
  if (!raw) notFound();
  const [job] = await toJobRows(actor, [raw], new Map());
  const start = startOf(job);
  const end = endOf(job);
  const reasons = job.status === "IN_PROGRESS" || job.status === "ARRIVED" ? await listLostReasons(actor, listLostReasonsQuerySchema.parse({})).catch(() => []) : [];
  const busy = t("TECH.WORKING_ON_IT");
  const hidden = { jobId: job.id };

  const now = new Date();
  const finishing = job.status === "IN_PROGRESS";

  return (
    <div className="space-y-4">
      <section className="-mx-4 bg-deep px-4 pb-5 pt-1 text-white">
        <a href="/tech" className="-ms-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-sm font-medium text-deep-muted hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun">
          <ChevronIcon back />
          {t("TECH.TAB_TODAY")}
        </a>
        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="text-sm text-deep-muted" dir="ltr">#{job.number}</span>
          <JobStatePill job={{ status: job.status, start }} t={t} now={now} />
        </div>
        <div className="mt-2 flex gap-3">
          <TypeBar jobTypeId={job.jobTypeId} className="w-1.5" />
          <div className="min-w-0">
            <h1 dir="auto" className="text-2xl font-semibold leading-tight rtl:text-right">{job.title ?? t("JOBS.UNTITLED")}</h1>
            <p className="mt-1 text-base text-deep-muted">{start && end ? `${formatShortDate(start, locale, timeZone)} · ${formatClockRange(start, end, locale, timeZone)}` : t("JOBS.NO_TIME_YET")}</p>
          </div>
        </div>
        <div className="mt-5">
          <Stepper status={job.status} t={t} />
        </div>
      </section>

      <section id="finish" className="rounded-panel border border-line bg-surface p-4">
        {finishing ? (
          <TechActionForm action={finishVisitAction} hidden={hidden} submitLabel={t("TECH.ACTION_FINISH")} pendingLabel={busy} submitIcon={<CheckCircleIcon width={20} height={20} />} className="space-y-4">
            <fieldset>
              <legend className="mb-2 text-base font-semibold text-ink">{t("OUTCOME.SUBTITLE")}</legend>
              <div className="grid gap-2">
                {FINISH_OUTCOMES.map((outcome, index) => (
                  <label key={outcome} className="flex min-h-12 items-center gap-3 rounded-xl border border-line px-3 has-[:checked]:border-teal has-[:checked]:bg-teal-50">
                    <input type="radio" name="outcome" value={outcome} defaultChecked={index === 0} className="h-5 w-5 accent-teal" required />
                    <span className="text-sm text-ink">{t(`TECH.OUTCOME_${outcome}`)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div>
              <label htmlFor="lost-reason" className="mb-1 block text-sm font-medium text-ink">{t("TECH.LOST_REASON_LABEL")}</label>
              <Select
                id="lost-reason"
                name="lostReasonId"
                placeholder={t("TECH.LOST_REASON_NONE")}
                options={reasons.map((reason) => ({ value: String(reason.id), label: t(`TECH.LOST_REASON.${String(reason.code).toUpperCase().replace(/-/g, "_")}`) }))}
              />
              <p className="mt-1 text-xs text-ink-muted">{t("TECH.LOST_REASON_HINT")}</p>
            </div>
            <div>
              <label htmlFor="finish-notes" className="mb-1 block text-sm font-medium text-ink">{t("OUTCOME.NOTES")}</label>
              <textarea id="finish-notes" name="notes" rows={3} maxLength={4000} className="block w-full rounded-lg border border-line-strong px-3 py-2 text-base text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal" />
            </div>
          </TechActionForm>
        ) : (
          (NextStep({ job, t, finishInline: true }) ?? (
            <p className="flex items-center gap-2 text-sm font-medium text-success">
              <CheckCircleIcon />
              {t("TECH.VISIT_DONE")}
            </p>
          ))
        )}
      </section>

      <section className="space-y-3 rounded-panel border border-line bg-surface p-4">
        <h2 className="text-sm font-semibold text-ink-muted">{t("JOBS.ADDRESS")}</h2>
        {job.address ? (
          <div className="text-base text-ink">
            <p><bdi>{job.address.line1}</bdi></p>
            <p className="text-ink-muted">{[job.address.city, job.address.region, job.address.postalCode].filter(Boolean).join(", ")}</p>
            {job.address.accessInstructions ? <p dir="auto" className="mt-2 rounded-lg bg-sun-soft px-3 py-2 text-sm text-sun-ink rtl:text-right">{job.address.accessInstructions}</p> : null}
          </div>
        ) : null}
        <p className="text-sm text-ink">{job.customerName}</p>
        <ContactButtons job={job} t={t} />
      </section>

      <section className="rounded-panel border border-line bg-surface p-4">
        <TechActionForm action={addNoteAction} hidden={hidden} variant="secondary" submitLabel={t("TECH.SAVE_NOTE")} pendingLabel={busy} submitIcon={<NoteIcon />} className="space-y-3">
          <label htmlFor="note-body" className="block text-sm font-semibold text-ink">{t("TECH.ADD_NOTE")}</label>
          <textarea id="note-body" name="body" rows={3} required maxLength={4000} placeholder={t("TECH.NOTE_PLACEHOLDER")} className="block w-full rounded-lg border border-line-strong px-3 py-2 text-base text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal" />
        </TechActionForm>
      </section>
    </div>
  );
}
