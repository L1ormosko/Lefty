import { DatePicker, Select, TextInput } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import { localIsoDate } from "@/lib/zoned-time";
import { ActionDialog } from "../../admin/_components/ActionDialog";
import { AdminField } from "../../admin/_components/AdminField";
import { assignJobAction, changeJobStatusAction, rescheduleJobAction } from "../../jobs/actions";
import { endOf, startOf } from "../../../_lib/job-rows";
import type { JobDetail } from "../../_lib/job-detail";

/** "09:30" of an instant in a zone, for pre-filling time inputs. */
function clockOf(date: Date, zone: string): string {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: zone }).format(date);
}

/**
 * The drawer footer: the job's allowed office actions as dialogs (assign is the primary one when nobody has the job).
 * Each dialog posts to a server action that calls one jobs service; hidden buttons are a convenience, not the check.
 */
export function JobActions({ detail, t, timeZone }: { detail: JobDetail; t: TranslateFn; timeZone: string }) {
  const { job } = detail;
  const zone = job.timeZone ?? timeZone;
  const start = startOf(job) ?? new Date();
  const end = endOf(job) ?? new Date(start.getTime() + 2 * 3_600_000);
  const common = { cancelLabel: t("COMMON.CANCEL"), closeLabel: t("COMMON.CLOSE") };
  const unassigned = job.assigneeIds.length === 0;
  return (
    <>
      {detail.nextStatuses.length > 0 ? (
        <ActionDialog {...common} triggerLabel={t("JOBS.CHANGE_STATUS")} title={t("JOBS.CHANGE_STATUS")} description={t("JOBS.CHANGE_STATUS_HINT")} submitLabel={t("JOBS.CHANGE_STATUS")} action={changeJobStatusAction}>
          <input type="hidden" name="jobId" value={job.id} />
          <AdminField label={t("JOBS.NEW_STATUS")} htmlFor={`status-${job.id}`} required>
            <Select id={`status-${job.id}`} name="toStatus" required options={detail.nextStatuses.map((status) => ({ value: status, label: t(`JOB.STATUS.${status}`) }))} />
          </AdminField>
          <AdminField label={t("JOBS.REASON")} htmlFor={`status-reason-${job.id}`} hint={t("JOBS.REASON_HINT")}>
            <TextInput id={`status-reason-${job.id}`} name="reason" maxLength={500} />
          </AdminField>
        </ActionDialog>
      ) : null}
      {detail.mayReschedule ? (
        <ActionDialog {...common} triggerLabel={t("JOBS.RESCHEDULE")} title={t("JOBS.RESCHEDULE")} description={t("JOBS.RESCHEDULE_HINT", { zone })} submitLabel={t("COMMON.SAVE")} action={rescheduleJobAction}>
          <input type="hidden" name="jobId" value={job.id} />
          <input type="hidden" name="zone" value={zone} />
          <AdminField label={t("JOBS.DATE")} htmlFor={`date-${job.id}`} required>
            <DatePicker id={`date-${job.id}`} name="date" required defaultValue={localIsoDate(start.getTime(), zone)} />
          </AdminField>
          <div className="grid grid-cols-2 gap-3">
            <AdminField label={t("JOBS.FROM")} htmlFor={`from-${job.id}`} required>
              <TextInput id={`from-${job.id}`} name="from" type="time" required defaultValue={clockOf(start, zone)} />
            </AdminField>
            <AdminField label={t("JOBS.TO")} htmlFor={`to-${job.id}`} required>
              <TextInput id={`to-${job.id}`} name="to" type="time" required defaultValue={clockOf(end, zone)} />
            </AdminField>
          </div>
          <AdminField label={t("JOBS.REASON")} htmlFor={`reschedule-reason-${job.id}`}>
            <TextInput id={`reschedule-reason-${job.id}`} name="reason" maxLength={500} />
          </AdminField>
        </ActionDialog>
      ) : null}
      {detail.mayAssign ? (
        <ActionDialog
          {...common}
          triggerVariant={unassigned ? "primary" : "secondary"}
          triggerLabel={t(unassigned ? "JOBS.ASSIGN" : "JOBS.REASSIGN")}
          title={t(unassigned ? "JOBS.ASSIGN" : "JOBS.REASSIGN")}
          description={t("JOBS.ASSIGN_HINT")}
          submitLabel={t(unassigned ? "JOBS.ASSIGN" : "JOBS.REASSIGN")}
          action={assignJobAction}
        >
          <input type="hidden" name="jobId" value={job.id} />
          <input type="hidden" name="expectedAssignmentId" value={job.activeAssignmentId ?? "none"} />
          {detail.eligible.length === 0 ? (
            <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">{t("JOBS.NO_ELIGIBLE")}</p>
          ) : (
            <AdminField label={t("JOBS.TECHNICIAN")} htmlFor={`assignee-${job.id}`} required>
              <Select id={`assignee-${job.id}`} name="employeeId" required placeholder={t("JOBS.CHOOSE_TECHNICIAN")} options={detail.eligible.filter((entry) => !job.assigneeIds.includes(entry.id)).map((entry) => ({ value: entry.id, label: entry.name }))} />
            </AdminField>
          )}
          {unassigned ? null : (
            <AdminField label={t("JOBS.REASON")} htmlFor={`assign-reason-${job.id}`}>
              <TextInput id={`assign-reason-${job.id}`} name="reason" maxLength={500} />
            </AdminField>
          )}
        </ActionDialog>
      ) : null}
    </>
  );
}
