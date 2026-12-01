import { Badge, CheckCircleIcon, DatePicker, EmptyState, PageHeader, TextInput, cx } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import type { Actor } from "@/server/core";
import { getCustomer } from "@/server/customers";
import { listFollowUps, listFollowUpsQuerySchema } from "@/server/follow-ups";
import { getJob } from "@/server/jobs";
import { getLead } from "@/server/leads";
import { getCase } from "@/server/recovery";
import { formatClock, formatDateTimeShort, formatRelativeTime, formatShortDate, localDay } from "../../_lib/format";
import { requireFullSession } from "../../_lib/page-context";
import { LeadsSectionNav } from "../_components/LeadsSectionNav";
import { clockValue, dateValue } from "../_lib/form-time";
import { AccessDenied } from "../admin/_components/AdminPage";
import { ActionDialog } from "../admin/_components/ActionDialog";
import { AdminField } from "../admin/_components/AdminField";
import { loadForPage } from "../admin/_lib/page-guard";
import { holdsUnitScope } from "../navigation";
import { completeFollowUpAction, rescheduleFollowUpAction } from "./actions";

interface Task {
  id: string;
  title: string;
  description: string | null;
  dueAt: Date;
  priority: string;
  status: string;
  targetType: "LEAD" | "CUSTOMER" | "JOB" | "RECOVERY_CASE";
  targetHref: string | null;
  targetLabel: string | null;
}

const asString = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);

/** A customer's name the viewer may read (null when hidden). */
async function customerName(actor: Actor, id: string | null): Promise<string | null> {
  return id ? getCustomer(actor, id).then((row) => asString(row.name), () => null) : null;
}

/** Where a task points, as a link and a name the viewer may read (a target they cannot read keeps only its kind). */
async function describeTarget(actor: Actor, row: Record<string, unknown>): Promise<{ href: string | null; label: string | null }> {
  const id = asString(row.leadId) ?? asString(row.customerId) ?? asString(row.jobId) ?? asString(row.recoveryCaseId);
  if (!id) return { href: null, label: null };
  switch (row.targetType) {
    case "LEAD":
      return getLead(actor, id).then(
        async (lead) => ({ href: `/leads?queue=all&lead=${id}`, label: [`#${String(lead.number ?? "")}`, asString(lead.contactName) ?? (await customerName(actor, asString(lead.customerId)))].filter(Boolean).join(" · ") }),
        () => ({ href: null, label: null }),
      );
    case "CUSTOMER":
      return getCustomer(actor, id).then((customer) => ({ href: `/customers/${id}`, label: asString(customer.name) }), () => ({ href: null, label: null }));
    case "JOB":
      return getJob(actor, id).then((job) => ({ href: `/jobs?job=${id}`, label: [`#${String(job.number ?? "")}`, asString(job.title)].filter(Boolean).join(" · ") }), () => ({ href: null, label: null }));
    case "RECOVERY_CASE":
      return getCase(actor, id).then(
        async (item) => ({ href: `/recovery?case=${id}`, label: [`#${String(item.number ?? "")}`, await customerName(actor, asString(item.customerId))].filter(Boolean).join(" · ") }),
        () => ({ href: null, label: null }),
      );
    default:
      return { href: null, label: null };
  }
}

function TaskList({ tasks, tone, t, locale, timeZone, showDate }: { tasks: Task[]; tone: "coral" | "sun" | "teal"; t: TranslateFn; locale: string; timeZone: string; showDate: boolean }) {
  const common = { cancelLabel: t("COMMON.CANCEL"), closeLabel: t("COMMON.CLOSE") };
  const now = new Date();
  return (
    <ul className="divide-y divide-line/70">
      {tasks.map((task) => (
        <li key={task.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
          <span aria-hidden="true" className={cx("h-10 w-1 shrink-0 rounded-full", tone === "coral" ? "bg-coral" : tone === "sun" ? "bg-sun" : "bg-teal")} />
          <div className="w-28 shrink-0 text-sm">
            <span className={cx("block font-semibold", tone === "coral" ? "text-coral-ink" : "text-ink")}>{showDate ? formatShortDate(task.dueAt, locale, timeZone) : formatClock(task.dueAt, locale, timeZone)}</span>
            <span className="block text-xs text-ink-muted">{tone === "coral" ? formatRelativeTime(task.dueAt, locale, timeZone, now) : showDate ? formatClock(task.dueAt, locale, timeZone) : ""}</span>
          </div>
          <div className="min-w-0 flex-1 basis-72">
            <p className="flex flex-wrap items-center gap-2">
              <span dir="auto" className="font-medium text-ink rtl:text-right">{task.title}</span>
              {task.priority === "HIGH" || task.priority === "URGENT" ? <Badge variant={task.priority === "URGENT" ? "danger" : "warning"}>{t(`LEAD.PRIORITY_${task.priority}`)}</Badge> : null}
              {task.status === "IN_PROGRESS" ? <Badge variant="brand">{t("FOLLOW_UP.STATUS.IN_PROGRESS")}</Badge> : null}
            </p>
            <p className="mt-0.5 text-xs text-ink-muted">
              {t(`FOLLOW_UP.TARGET.${task.targetType}`)}
              {task.targetHref ? (
                <>
                  {" · "}
                  <a href={task.targetHref} className="font-medium text-teal-700 hover:underline"><bdi>{task.targetLabel ?? t("FOLLOW_UPS.OPEN_TARGET")}</bdi></a>
                </>
              ) : null}
              {task.description ? <span dir="auto"> · {task.description}</span> : null}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <ActionDialog {...common} triggerLabel={t("FOLLOW_UPS.RESCHEDULE")} title={t("FOLLOW_UPS.RESCHEDULE")} description={task.title} submitLabel={t("COMMON.SAVE")} action={rescheduleFollowUpAction}>
              <input type="hidden" name="followUpId" value={task.id} />
              <input type="hidden" name="zone" value={timeZone} />
              <div className="grid grid-cols-[1fr_8rem] gap-3">
                <AdminField label={t("JOBS.DATE")} htmlFor={`fu-date-${task.id}`} required>
                  <DatePicker id={`fu-date-${task.id}`} name="date" required defaultValue={dateValue(task.dueAt, timeZone)} />
                </AdminField>
                <AdminField label={t("LEADS.TIME")} htmlFor={`fu-time-${task.id}`} required>
                  <TextInput id={`fu-time-${task.id}`} name="time" type="time" required defaultValue={clockValue(task.dueAt, timeZone)} />
                </AdminField>
              </div>
              <p className="text-xs text-ink-muted">{t("FOLLOW_UPS.WAS_DUE", { when: formatDateTimeShort(task.dueAt, locale, timeZone) })}</p>
            </ActionDialog>
            <ActionDialog {...common} triggerLabel={t("FOLLOW_UP.ACTION.COMPLETE")} title={t("FOLLOW_UP.ACTION.COMPLETE")} description={task.title} submitLabel={t("FOLLOW_UP.ACTION.COMPLETE")} action={completeFollowUpAction}>
              <input type="hidden" name="followUpId" value={task.id} />
              <AdminField label={t("FOLLOW_UPS.WHAT_HAPPENED")} htmlFor={`fu-note-${task.id}`}>
                <textarea id={`fu-note-${task.id}`} name="note" maxLength={2000} rows={3} dir="auto" className="block w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink" />
              </AdminField>
            </ActionDialog>
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * Follow-ups (§5.6, §5.9): MY open tasks, in three groups — overdue, today, upcoming — each with a link to what it is about,
 * "Reschedule" and "Mark done". Reads `listFollowUps` for the viewer's own employee record.
 */
export default async function FollowUpsPage() {
  const { actor, t, locale, timeZone } = await requireFullSession();
  if (!(await holdsUnitScope(actor, "follow_ups.view"))) return <AccessDenied t={t} />;

  const loaded = actor.employeeId ? await loadForPage(() => listFollowUps(actor, listFollowUpsQuerySchema.parse({ assigneeEmployeeId: "me", status: "open", limit: "100" }))) : null;
  if (loaded?.denied) return <AccessDenied t={t} />;
  const rows = loaded?.data.data ?? [];
  const tasks: Task[] = await Promise.all(
    rows.map(async (row) => {
      const target = await describeTarget(actor, row);
      return {
        id: String(row.id),
        title: String(row.title ?? ""),
        description: asString(row.description),
        dueAt: new Date(row.dueAt as string | Date),
        priority: String(row.priority ?? "NORMAL"),
        status: String(row.status),
        targetType: String(row.targetType) as Task["targetType"],
        targetHref: target.href,
        targetLabel: target.label,
      };
    }),
  );

  const now = new Date();
  const today = localDay(timeZone, now);
  const overdue = tasks.filter((task) => task.dueAt.getTime() < now.getTime());
  const dueToday = tasks.filter((task) => task.dueAt.getTime() >= now.getTime() && task.dueAt.getTime() < today.end.getTime());
  const upcoming = tasks.filter((task) => task.dueAt.getTime() >= today.end.getTime());
  const groups = [
    { id: "overdue", title: t("FOLLOW_UPS.OVERDUE"), tasks: overdue, tone: "coral" as const, showDate: true },
    { id: "today", title: t("FOLLOW_UPS.TODAY"), tasks: dueToday, tone: "sun" as const, showDate: false },
    { id: "upcoming", title: t("FOLLOW_UPS.UPCOMING"), tasks: upcoming, tone: "teal" as const, showDate: true },
  ];

  return (
    <div className="mx-auto max-w-[86rem] space-y-5">
      <LeadsSectionNav actor={actor} t={t} current="follow-ups" />
      <PageHeader title={t("FOLLOW_UPS.TITLE")} description={t("FOLLOW_UPS.INTRO")} />
      {!actor.employeeId ? (
        <div className="rounded-panel border border-line bg-surface">
          <EmptyState title={t("FOLLOW_UPS.NO_EMPLOYEE_TITLE")} description={t("FOLLOW_UPS.NO_EMPLOYEE_DESCRIPTION")} />
        </div>
      ) : tasks.length === 0 ? (
        <div className="rounded-panel border border-line bg-surface">
          <EmptyState icon={<CheckCircleIcon width={22} height={22} />} title={t("FOLLOW_UPS.EMPTY_TITLE")} description={t("FOLLOW_UPS.EMPTY_DESCRIPTION")} />
        </div>
      ) : (
        groups.map((group) => (
          <section key={group.id} aria-labelledby={`fu-${group.id}`} className="rounded-panel border border-line bg-surface">
            <header className="flex items-baseline justify-between gap-3 border-b border-line px-5 pb-3 pt-4">
              <h2 id={`fu-${group.id}`} className={cx("text-base font-semibold", group.id === "overdue" && group.tasks.length > 0 ? "text-coral-ink" : "text-ink")}>{group.title}</h2>
              <span className="text-sm text-ink-muted">{group.tasks.length}</span>
            </header>
            {group.tasks.length === 0 ? (
              <p className="px-5 py-4 text-sm text-ink-muted">{t(`FOLLOW_UPS.NONE_${group.id.toUpperCase()}`)}</p>
            ) : (
              <TaskList tasks={group.tasks} tone={group.tone} t={t} locale={locale} timeZone={timeZone} showDate={group.showDate} />
            )}
          </section>
        ))
      )}
    </div>
  );
}
