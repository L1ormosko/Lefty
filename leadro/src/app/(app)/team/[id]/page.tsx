import Link from "next/link";
import { Avatar, Card, DatePicker, EmptyState, Pill, Select, Tabs, TextInput, buttonClass } from "@/components/ui";
import type { Locale, MessageKey, TranslateFn } from "@/lib/i18n";
import { localIsoDate } from "@/lib/zoned-time";
import { can } from "@/server/authz";
import type { Actor } from "@/server/core";
import { listDataChallenges } from "@/server/data-challenges";
import { getEmployeeDevelopment } from "@/server/development-dashboard";
import { getEmployee } from "@/server/employees";
import { listCertifications, listQualifications, listSkills } from "@/server/qualifications";
import { listAssignments, listCourses, listRecords } from "@/server/training";
import { formatDateTimeShort, formatRelativeTime } from "../../../_lib/format";
import { loadPeopleNames } from "../../../_lib/job-rows";
import { requireFullSession } from "../../../_lib/page-context";
import { MetricGroups, type MetricEntry } from "../../../_components/people/MetricGroups";
import { CompensationNote, ExpiryPill, PeopleStatusPill, formatCalendarDate } from "../../../_components/people/PeopleBits";
import { ListTable } from "../../_components/ListTable";
import { ActionDialog } from "../../admin/_components/ActionDialog";
import { AdminField } from "../../admin/_components/AdminField";
import { AccessDenied } from "../../admin/_components/AdminPage";
import { fullNameOf, showDate, type SearchParams } from "../../admin/_lib/format";
import { forbiddenAsNull, loadActiveUnits } from "../../admin/_lib/options";
import { loadForPage, queryParam } from "../../admin/_lib/page-guard";
import { assignTrainingAction, rejectChallengeAction, takeChallengeAction, upholdChallengeAction } from "../actions";

const TABS = ["profile", "qualifications", "training", "development", "challenges"] as const;
type HubTab = (typeof TABS)[number];

interface TabProps {
  actor: Actor;
  employeeId: string;
  t: TranslateFn;
  locale: Locale;
  timeZone: string;
}

/** Profile: the employee record as `getEmployee` projected it for the viewer, and the honest compensation line. */
async function ProfileTab({ actor, employeeId, t, locale, timeZone, employee }: TabProps & { employee: Record<string, unknown> }) {
  const [units, mayEdit] = await Promise.all([loadActiveUnits(actor, { active: "all" }), can(actor, "employees.edit", { employeeId })]);
  const hidden = t("ADMIN.HIDDEN_FIELD");
  const show = (value: unknown) => (value === undefined ? hidden : value === null || value === "" ? "—" : String(value));
  const currentUnits = (employee.currentOrgUnitIds as string[] | undefined)?.map((id) => units.find((unit) => unit.id === id)?.name ?? t("ADMIN.HISTORY_UNKNOWN_UNIT"));
  const fields: Array<[string, string, boolean?]> = [
    [t("ADMIN.EMPLOYEE_JOB_TITLE"), show(employee.jobTitle)],
    [t("ADMIN.EMPLOYEE_TEAM"), currentUnits === undefined ? hidden : currentUnits.length === 0 ? t("ADMIN.EMPLOYEE_UNPLACED") : currentUnits.join(", ")],
    [t("ADMIN.EMPLOYEE_NUMBER"), show(employee.employeeNumber), true],
    [t("ADMIN.EMPLOYEE_EMAIL"), show(employee.email), true],
    [t("ADMIN.EMPLOYEE_PHONE"), show(employee.phone), true],
    [t("ADMIN.EMPLOYEE_HIRE_DATE"), employee.hireDate === undefined ? hidden : showDate(employee.hireDate, { locale, timeZone })],
  ];
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
      <Card title={t("ADMIN.EMPLOYEE_DETAILS")} action={mayEdit.allowed ? <a href={`/admin/employees/${employeeId}`} className="text-sm font-medium text-teal-700 hover:underline">{t("PEOPLE.MANAGE_RECORD")}</a> : undefined}>
        <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
          {fields.map(([label, value, ltr]) => (
            <div key={label}>
              <dt className="text-ink-muted">{label}</dt>
              <dd className="mt-0.5 font-medium text-ink">{ltr ? <bdi dir="ltr">{value}</bdi> : value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <div className="space-y-3">
        <CompensationNote t={t} />
      </div>
    </div>
  );
}

/** Qualifications: skills and credentials with their verification status and an expiry badge (`listQualifications`). */
async function QualificationsTab({ actor, employeeId, t, locale, timeZone }: TabProps) {
  const [page, skills, certifications] = await Promise.all([
    listQualifications(actor, { employeeId, limit: 100 }),
    forbiddenAsNull(listSkills(actor, { limit: 200 })),
    forbiddenAsNull(listCertifications(actor, { limit: 200 })),
  ]);
  const skillName = new Map((skills?.data ?? []).map((skill) => [skill.id, skill.name]));
  const certificationName = new Map((certifications?.data ?? []).map((certification) => [certification.id, certification.name]));
  const today = localIsoDate(Date.now(), timeZone);
  const rows = [...page.data].sort((a, b) => (a.kind === "SKILL" ? 1 : 0) - (b.kind === "SKILL" ? 1 : 0) || (a.expiresAt ?? "9999").localeCompare(b.expiresAt ?? "9999"));
  return (
    <ListTable
      caption={t("PEOPLE.TAB_QUALIFICATIONS")}
      rows={rows}
      rowKey={(row) => row.id}
      emptyTitle={t("PEOPLE.QUALIFICATIONS_EMPTY_TITLE")}
      emptyDescription={t("PEOPLE.QUALIFICATIONS_EMPTY_DESCRIPTION")}
      isHot={(row) => row.expiresAt !== null && row.expiresAt < today}
      columns={[
        {
          key: "name",
          header: t("PEOPLE.COL_QUALIFICATION"),
          cell: (row) => (
            <span>
              <span className="block font-medium text-ink">{(row.skillId ? skillName.get(row.skillId) : row.certificationId ? certificationName.get(row.certificationId) : null) ?? t("PEOPLE.NAME_NOT_VISIBLE")}</span>
              <span className="block text-xs text-ink-muted first-letter:uppercase">
                {t(`QUALIFICATION.KIND.${row.kind}` as MessageKey)}
                {row.level ? ` · ${t("PEOPLE.LEVEL", { level: row.level })}` : ""}
              </span>
            </span>
          ),
        },
        { key: "authority", header: t("PEOPLE.COL_ISSUED_BY"), cell: (row) => <span className="text-ink-muted"><bdi>{row.issuingAuthority ?? "—"}</bdi></span> },
        { key: "status", header: t("FINANCE_UI.COL_STATUS"), cell: (row) => <PeopleStatusPill status={row.status} prefix="QUALIFICATION.STATUS" t={t} /> },
        { key: "expiry", header: t("PEOPLE.COL_EXPIRY"), cell: (row) => (row.kind === "SKILL" ? <span className="text-ink-muted">—</span> : <ExpiryPill expiresAt={row.expiresAt} today={today} t={t} locale={locale} />) },
      ]}
    />
  );
}

/** Training: open and past assignments, completions with their expiry, and "assign a course" (`training.assign`). */
async function TrainingTab({ actor, employeeId, t, locale, timeZone }: TabProps) {
  const [assignments, records, courses, mayAssign] = await Promise.all([
    listAssignments(actor, { employeeId, limit: 50 }),
    listRecords(actor, { employeeId, limit: 50 }),
    listCourses(actor, { limit: 200, includeArchived: true }),
    can(actor, "training.assign", { employeeId }),
  ]);
  const courseName = new Map(courses.data.map((course) => [course.id, course.name]));
  const today = localIsoDate(Date.now(), timeZone);
  const active = courses.data.filter((course) => course.active);
  return (
    <div className="space-y-6">
      <section className="space-y-3" aria-labelledby="assignments-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="assignments-heading" className="text-base font-semibold text-ink">{t("PEOPLE.ASSIGNMENTS")}</h2>
          {mayAssign.allowed && active.length > 0 ? (
            <ActionDialog triggerLabel={t("PEOPLE.ASSIGN_COURSE")} triggerVariant="primary" title={t("PEOPLE.ASSIGN_COURSE")} description={t("PEOPLE.ASSIGN_COURSE_HINT")} submitLabel={t("COMMON.ASSIGN")} cancelLabel={t("COMMON.CANCEL")} closeLabel={t("COMMON.CLOSE")} action={assignTrainingAction}>
              <input type="hidden" name="employeeId" value={employeeId} />
              <AdminField label={t("PEOPLE.COURSE")} htmlFor="assign-course" required>
                <Select id="assign-course" name="courseId" required placeholder={t("ADMIN.CHOOSE")} options={active.map((course) => ({ value: course.id, label: course.name }))} />
              </AdminField>
              <AdminField label={t("PEOPLE.DUE_DATE")} htmlFor="assign-due" hint={t("PEOPLE.DUE_DATE_HINT")}>
                <DatePicker id="assign-due" name="dueDate" min={today} />
              </AdminField>
              <AdminField label={t("FINANCE_UI.NOTE")} htmlFor="assign-note">
                <TextInput id="assign-note" name="note" maxLength={2000} />
              </AdminField>
            </ActionDialog>
          ) : null}
        </div>
        <ListTable
          caption={t("PEOPLE.ASSIGNMENTS")}
          rows={assignments.data}
          rowKey={(row) => row.id}
          isHot={(row) => row.overdue}
          emptyTitle={t("PEOPLE.ASSIGNMENTS_EMPTY_TITLE")}
          emptyDescription={t("PEOPLE.ASSIGNMENTS_EMPTY_DESCRIPTION")}
          columns={[
            { key: "course", header: t("PEOPLE.COURSE"), cell: (row) => <span className="font-medium text-ink">{courseName.get(row.courseId) ?? t("PEOPLE.NAME_NOT_VISIBLE")}</span> },
            { key: "due", header: t("PEOPLE.DUE_DATE"), cell: (row) => (row.dueDate ? <span className={row.overdue ? "font-medium text-coral-ink" : "text-ink"}>{formatCalendarDate(row.dueDate, locale)}</span> : <span className="text-ink-muted">{t("PEOPLE.NO_DUE_DATE")}</span>) },
            { key: "source", header: t("PEOPLE.COL_SOURCE"), cell: (row) => <span className="text-ink-muted">{t(`TRAINING.ASSIGNMENT_SOURCE.${row.source}` as MessageKey)}</span> },
            { key: "status", header: t("FINANCE_UI.COL_STATUS"), cell: (row) => (row.overdue ? <Pill tone="problem">{t("TRAINING.ASSIGNMENT.OVERDUE")}</Pill> : <PeopleStatusPill status={row.status} prefix="TRAINING.ASSIGNMENT_STATUS" t={t} />) },
          ]}
        />
      </section>
      <section className="space-y-3" aria-labelledby="records-heading">
        <h2 id="records-heading" className="text-base font-semibold text-ink">{t("PEOPLE.COMPLETIONS")}</h2>
        <ListTable
          caption={t("PEOPLE.COMPLETIONS")}
          rows={records.data}
          rowKey={(row) => row.id}
          emptyTitle={t("PEOPLE.COMPLETIONS_EMPTY_TITLE")}
          emptyDescription={t("PEOPLE.COMPLETIONS_EMPTY_DESCRIPTION")}
          columns={[
            { key: "course", header: t("PEOPLE.COURSE"), cell: (row) => <span className="font-medium text-ink">{courseName.get(row.courseId) ?? t("PEOPLE.NAME_NOT_VISIBLE")}</span> },
            { key: "completed", header: t("PEOPLE.COMPLETED_ON"), cell: (row) => formatDateTimeShort(row.completedAt, locale, timeZone) },
            { key: "evidence", header: t("PEOPLE.EVIDENCE"), cell: (row) => <span className="text-ink-muted"><bdi dir="ltr">{row.evidence.reference ?? row.evidence.fileName ?? "—"}</bdi></span> },
            { key: "status", header: t("FINANCE_UI.COL_STATUS"), cell: (row) => <PeopleStatusPill status={row.status} prefix="TRAINING.RECORD_STATUS" t={t} /> },
            { key: "expiry", header: t("PEOPLE.COL_EXPIRY"), cell: (row) => <ExpiryPill expiresAt={row.expiresAt} today={today} t={t} locale={locale} /> },
          ]}
        />
      </section>
    </div>
  );
}

/**
 * Development (spec 10.4): the manager development dashboard (`getEmployeeDevelopment`). Per dimension, each published metric
 * on its own with its sample and evidence and the position among comparable colleagues in words — never one score. Coaching
 * notes and plans only when the service returned them for this viewer.
 */
async function DevelopmentTab({ actor, employeeId, t, locale, timeZone }: TabProps) {
  const loaded = await loadForPage(() => getEmployeeDevelopment(actor, employeeId));
  if (loaded.denied) return <Card><p className="text-sm text-ink-muted">{t("DEVELOPMENT.DASHBOARD.SECTION_NOT_VISIBLE")}</p></Card>;
  const view = loaded.data;
  const [people, courses] = await Promise.all([loadPeopleNames(actor), forbiddenAsNull(listCourses(actor, { limit: 200, includeArchived: true }))]);
  const courseName = new Map((courses?.data ?? []).map((course) => [course.id, course.name]));
  const entries: MetricEntry[] = view.metrics.map((metric) => ({
    id: metric.current.valueId,
    kind: metric.kind,
    dimension: metric.dimension,
    jobTypeId: metric.jobTypeId,
    jobCategory: metric.jobCategory,
    numerator: metric.current.numerator,
    denominator: metric.current.denominator,
    sampleSize: metric.current.sampleSize,
    enoughData: metric.current.enoughData,
    evidenceCount: metric.current.evidenceCount,
    periodStart: metric.current.periodStart,
    periodEnd: metric.current.periodEnd,
    numeratorKind: metric.numeratorKind,
    history: metric.history,
    position: metric.position,
    assessment: metric.assessment,
  }));
  const notVisible = <p className="text-sm text-ink-muted">{t("DEVELOPMENT.DASHBOARD.SECTION_NOT_VISIBLE")}</p>;
  return (
    <div className="space-y-6">
      <p className="rounded-lg bg-teal-50 px-4 py-2.5 text-sm text-teal-700">{t("DEVELOPMENT.DASHBOARD.NOT_A_SCORE")}</p>
      {entries.length > 0 ? <MetricGroups entries={entries} t={t} locale={locale} /> : <Card><EmptyState title={t("PEOPLE.NO_METRICS_TITLE")} description={t("PEOPLE.NO_METRICS_DESCRIPTION")} /></Card>}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title={t("PEOPLE.COACHING_NOTES")}>
          {view.coachingNotes === null ? notVisible : view.coachingNotes.length === 0 ? (
            <p className="text-sm text-ink-muted">{t("PEOPLE.COACHING_EMPTY")}</p>
          ) : (
            <ul className="space-y-4">
              {view.coachingNotes.map((note) => (
                <li key={note.id} className="border-s-2 border-teal-200 ps-3">
                  <p dir="auto" className="text-sm text-ink rtl:text-right">{note.body}</p>
                  <p className="mt-1 text-xs text-ink-muted">
                    <bdi>{people.byUser.get(note.authorId) ?? t("FINANCE_UI.SOMEONE")}</bdi>
                    {" · "}
                    {formatRelativeTime(note.occurredAt, locale, timeZone)}
                    {" · "}
                    {t(note.sharedWithEmployee ? "PEOPLE.SHARED" : "PEOPLE.PRIVATE")}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={t("PEOPLE.PLANS")}>
          {view.plans === null ? notVisible : view.plans.length === 0 ? (
            <p className="text-sm text-ink-muted">{t("PEOPLE.PLANS_EMPTY")}</p>
          ) : (
            <ul className="space-y-3">
              {view.plans.map((plan) => (
                <li key={plan.id} className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span dir="auto" className="block font-medium text-ink">{plan.title}</span>
                    {plan.summary ? <span dir="auto" className="block text-sm text-ink-muted">{plan.summary}</span> : null}
                    <span className="block text-xs text-ink-muted">
                      {plan.periodStart ? formatCalendarDate(plan.periodStart, locale) : ""} – {plan.periodEnd ? formatCalendarDate(plan.periodEnd, locale) : ""}
                    </span>
                  </span>
                  <PeopleStatusPill status={plan.status} prefix="DEVELOPMENT.PLAN_STATUS" t={t} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      {view.recommendations && view.recommendations.length > 0 ? (
        <Card title={t("PEOPLE.RECOMMENDATIONS")} description={t("TRAINING.RECOMMENDATION.DEVELOPMENT_ONLY")}>
          <ul className="space-y-2 text-sm">
            {view.recommendations.map((recommendation) => (
              <li key={recommendation.id} className="font-medium text-ink">{courseName.get(recommendation.courseId) ?? t("PEOPLE.NAME_NOT_VISIBLE")}</li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}

/** Challenges (spec 5.8 "employee-submitted corrections"): the employee's challenges and HR's review of them. */
async function ChallengesTab({ actor, employeeId, t, locale, timeZone }: TabProps) {
  const [page, people, mayAssign, mayDecide] = await Promise.all([
    listDataChallenges(actor, { employeeId, limit: 50 }),
    loadPeopleNames(actor),
    can(actor, "data_challenges.assign", { employeeId }),
    can(actor, "data_challenges.approve", { employeeId }),
  ]);
  const dialog = { cancelLabel: t("COMMON.CANCEL"), closeLabel: t("COMMON.CLOSE") };
  return (
    <ListTable
      caption={t("PEOPLE.TAB_CHALLENGES")}
      rows={page.data}
      rowKey={(row) => row.id}
      isHot={(row) => row.status === "OPEN"}
      emptyTitle={t("PEOPLE.CHALLENGES_EMPTY_TITLE")}
      emptyDescription={t("PEOPLE.CHALLENGES_EMPTY_DESCRIPTION")}
      columns={[
        {
          key: "what",
          header: t("PEOPLE.COL_CHALLENGE"),
          cell: (row) => (
            <span className="block max-w-xl">
              <span className="block text-xs font-medium text-ink-muted">{t(`DATA_CHALLENGE.TARGET.${row.targetType}` as MessageKey)}</span>
              <span dir="auto" className="block text-ink">{row.statement}</span>
              {row.resolution ? <span dir="auto" className="mt-1 block text-xs text-ink-muted">{row.resolution}</span> : null}
            </span>
          ),
        },
        { key: "raised", header: t("FINANCE_UI.COL_RAISED"), cell: (row) => <span className="whitespace-nowrap text-ink-muted">{formatRelativeTime(row.raisedAt, locale, timeZone)}</span> },
        { key: "reviewer", header: t("PEOPLE.COL_REVIEWER"), cell: (row) => (row.reviewerId ? <bdi>{people.byUser.get(row.reviewerId) ?? t("FINANCE_UI.SOMEONE")}</bdi> : <span className="text-ink-muted">{t("FINANCE_UI.NOBODY_YET")}</span>) },
        { key: "status", header: t("FINANCE_UI.COL_STATUS"), cell: (row) => <PeopleStatusPill status={row.status} prefix="DATA_CHALLENGE.STATUS" t={t} /> },
        {
          key: "actions",
          header: t("FINANCE_UI.COL_ACTIONS"),
          srOnly: true,
          cell: (row) =>
            row.status === "OPEN" || row.status === "UNDER_REVIEW" ? (
              <span className="flex flex-wrap justify-end gap-2">
                {mayAssign.allowed && row.reviewerId !== actor.userId ? (
                  <ActionDialog {...dialog} triggerLabel={t("FINANCE_UI.TAKE")} title={t("PEOPLE.TAKE_CHALLENGE")} description={t("PEOPLE.TAKE_CHALLENGE_HINT")} submitLabel={t("FINANCE_UI.TAKE")} action={takeChallengeAction}>
                    <input type="hidden" name="challengeId" value={row.id} />
                  </ActionDialog>
                ) : null}
                {mayDecide.allowed ? (
                  <>
                    <ActionDialog {...dialog} triggerLabel={t("PEOPLE.UPHOLD")} title={t("PEOPLE.UPHOLD")} description={t("PEOPLE.UPHOLD_HINT")} submitLabel={t("PEOPLE.UPHOLD")} action={upholdChallengeAction}>
                      <input type="hidden" name="challengeId" value={row.id} />
                      <AdminField label={t("PEOPLE.ANNOTATION")} htmlFor={`uphold-${row.id}`} required>
                        <TextInput id={`uphold-${row.id}`} name="resolution" required maxLength={4000} />
                      </AdminField>
                    </ActionDialog>
                    <ActionDialog {...dialog} triggerLabel={t("APPROVAL.DECISION.REJECT")} title={t("PEOPLE.REJECT_CHALLENGE")} submitLabel={t("APPROVAL.DECISION.REJECT")} destructive action={rejectChallengeAction}>
                      <input type="hidden" name="challengeId" value={row.id} />
                      <AdminField label={t("FINANCE_UI.REASON")} htmlFor={`reject-${row.id}`} required>
                        <TextInput id={`reject-${row.id}`} name="reason" required maxLength={4000} />
                      </AdminField>
                    </ActionDialog>
                  </>
                ) : null}
              </span>
            ) : null,
        },
      ]}
    />
  );
}

/** Which hub tabs this viewer can open (each by its own read permission over the employee; Profile always). */
async function visibleTabs(actor: Actor, employeeId: string): Promise<HubTab[]> {
  const resource = { employeeId };
  const [qualifications, training, performance, challenges] = await Promise.all([
    can(actor, "qualifications.view", resource),
    can(actor, "training.view", resource),
    can(actor, "performance.view", resource),
    can(actor, "data_challenges.view", resource),
  ]);
  return TABS.filter((tab) =>
    tab === "profile" ? true : tab === "qualifications" ? qualifications.allowed : tab === "training" ? training.allowed : tab === "development" ? performance.allowed : challenges.allowed,
  );
}

/**
 * The employee hub (spec 5.8, 10.4): one person, five link tabs (`?tab=`). Every tab reads its own service with the viewer's
 * grants over THIS employee; a tab the viewer cannot read is not offered.
 */
export default async function EmployeeHubPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  const { actor, t, locale, timeZone } = await requireFullSession();
  const { id } = await params;
  const loaded = await loadForPage(() => getEmployee(actor, id));
  if (loaded.denied) return <AccessDenied t={t} />;
  const employee = loaded.data;
  const tabs = await visibleTabs(actor, id);
  const requested = queryParam(await searchParams, "tab") as HubTab | undefined;
  const tab: HubTab = requested && tabs.includes(requested) ? requested : "profile";
  const name = fullNameOf(employee) || t("ADMIN.HIDDEN_FIELD");
  const props: TabProps = { actor, employeeId: id, t, locale, timeZone };

  return (
    <div className="mx-auto max-w-[86rem] space-y-5">
      <Link href="/team" className={buttonClass("ghost", "sm")}>{t("PEOPLE.BACK_TO_TEAM")}</Link>
      <header className="flex flex-wrap items-center gap-4">
        <Avatar name={name} size="lg" />
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-ink"><bdi>{name}</bdi></h1>
          <p className="text-sm text-ink-muted">{[employee.jobTitle, employee.employeeNumber].filter((part) => typeof part === "string" && part).join(" · ")}</p>
        </div>
        {typeof employee.status === "string" ? <PeopleStatusPill status={employee.status} prefix="PEOPLE.EMPLOYEE_STATUS" t={t} /> : null}
      </header>
      <Tabs label={name} items={tabs.map((entry) => ({ id: entry, label: t(`PEOPLE.TAB_${entry.toUpperCase()}` as MessageKey), href: entry === "profile" ? `/team/${id}` : `/team/${id}?tab=${entry}`, isCurrent: entry === tab }))} />
      {tab === "profile" ? <ProfileTab {...props} employee={employee} /> : null}
      {tab === "qualifications" ? <QualificationsTab {...props} /> : null}
      {tab === "training" ? <TrainingTab {...props} /> : null}
      {tab === "development" ? <DevelopmentTab {...props} /> : null}
      {tab === "challenges" ? <ChallengesTab {...props} /> : null}
    </div>
  );
}
