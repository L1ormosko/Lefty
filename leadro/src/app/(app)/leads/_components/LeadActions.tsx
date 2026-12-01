import { Checkbox, DatePicker, Select, TextInput } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import { ActionDialog } from "../../admin/_components/ActionDialog";
import { AdminField } from "../../admin/_components/AdminField";
import { assignLeadAction, changeLeadStatusAction, convertLeadAction, logContactAttemptAction } from "../actions";
import type { LeadDetail } from "../_lib/lead-detail";
import { ChannelSelect, FollowUpFields, OutcomeSelect } from "./LeadFormFields";

const PRIORITIES = ["LOW", "NORMAL", "HIGH", "URGENT"] as const;

/**
 * The drawer footer: the lead's next steps as dialogs. ONE of them is the primary (sun) action: give it an owner when it has
 * none, turn it into a job when it is ready, otherwise log the next call. Each dialog posts to a server action over ONE
 * leads service; hidden buttons are a convenience, not the check.
 */
export function LeadActions({ detail, t, timeZone }: { detail: LeadDetail; t: TranslateFn; timeZone: string }) {
  const { lead } = detail;
  const common = { cancelLabel: t("COMMON.CANCEL"), closeLabel: t("COMMON.CLOSE") };
  const unowned = !lead.ownerId;
  const ready = detail.mayConvert && (lead.status === "QUALIFIED" || lead.status === "SCHEDULED" || lead.status === "DISPATCHED");
  const primary: "assign" | "convert" | "log" = detail.mayAssign && unowned ? "assign" : ready ? "convert" : "log";
  const variant = (action: typeof primary) => (primary === action ? ("primary" as const) : ("secondary" as const));
  const meName = (id: string, name: string) => (id === detail.viewerEmployeeId ? t("LEADS.ME", { name: name || t("LEADS.YOU") }) : name);
  const assignees = detail.assignees
    .filter((entry) => entry.id !== lead.ownerId)
    .map((entry) => ({ value: entry.id, label: meName(entry.id, entry.name) }))
    .sort((a, b) => (a.value === detail.viewerEmployeeId ? -1 : b.value === detail.viewerEmployeeId ? 1 : a.label.localeCompare(b.label)));
  const flaggedLeads = detail.duplicates.filter((entry) => entry.kind === "LEAD_LEAD" && entry.otherLeadId && entry.otherLabel);

  return (
    <>
      {detail.statusChoices.length > 0 ? (
        <ActionDialog {...common} triggerLabel={t("LEAD.CHANGE_STATUS")} title={t("LEAD.CHANGE_STATUS")} description={t("LEADS.STATUS_HINT")} submitLabel={t("LEAD.CHANGE_STATUS")} action={changeLeadStatusAction}>
          <input type="hidden" name="leadId" value={lead.id} />
          <AdminField label={t("JOBS.NEW_STATUS")} htmlFor={`lead-status-${lead.id}`} required>
            <Select id={`lead-status-${lead.id}`} name="status" required options={detail.statusChoices.map((status) => ({ value: status, label: t(`LEAD.STATUS_${status}`) }))} />
          </AdminField>
          {flaggedLeads.length > 0 && detail.statusChoices.includes("DUPLICATE") ? (
            <AdminField label={t("LEADS.DUPLICATE_OF")} htmlFor={`lead-dup-of-${lead.id}`} hint={t("LEADS.DUPLICATE_OF_HINT")}>
              <Select id={`lead-dup-of-${lead.id}`} name="duplicateOfLeadId" placeholder={t("LEADS.CHOOSE")} options={flaggedLeads.map((entry) => ({ value: entry.otherLeadId ?? "", label: entry.otherLabel ?? "" }))} />
            </AdminField>
          ) : null}
          <AdminField label={t("LEAD.STATUS_REASON")} htmlFor={`lead-status-reason-${lead.id}`} hint={t("LEADS.REASON_HINT")}>
            <TextInput id={`lead-status-reason-${lead.id}`} name="reason" maxLength={500} />
          </AdminField>
        </ActionDialog>
      ) : null}

      {detail.mayAssign ? (
        <ActionDialog
          {...common}
          triggerVariant={variant("assign")}
          triggerLabel={t(unowned ? "LEAD.ASSIGN" : "LEAD.REASSIGN")}
          title={t(unowned ? "LEAD.ASSIGN" : "LEAD.REASSIGN")}
          description={t("LEADS.ASSIGN_HINT")}
          submitLabel={t(unowned ? "LEAD.ASSIGN" : "LEAD.REASSIGN")}
          action={assignLeadAction}
        >
          <input type="hidden" name="leadId" value={lead.id} />
          {detail.othersOpenAttempt ? <p className="rounded-lg bg-coral-soft px-3 py-2 text-sm text-coral-ink">{t("LEAD.CONFLICT_OPEN_ATTEMPT")}</p> : null}
          {assignees.length === 0 ? (
            <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">{t("LEADS.NO_ASSIGNEES")}</p>
          ) : (
            <AdminField label={t("LEADS.PERSON")} htmlFor={`lead-assignee-${lead.id}`} required>
              <Select id={`lead-assignee-${lead.id}`} name="employeeId" required placeholder={t("LEADS.CHOOSE")} options={assignees} />
            </AdminField>
          )}
          <AdminField label={t("LEAD.ASSIGN_REASON")} htmlFor={`lead-assign-reason-${lead.id}`} hint={t(unowned && !detail.othersOpenAttempt ? "LEADS.REASON_OPTIONAL" : "LEADS.REASON_NEEDED")}>
            <TextInput id={`lead-assign-reason-${lead.id}`} name="reason" maxLength={500} required={!unowned || detail.othersOpenAttempt} />
          </AdminField>
          {detail.othersOpenAttempt ? <Checkbox name="confirmOpenContactAttempt" label={t("LEAD.CONFIRM_CONFLICT")} /> : null}
          <Checkbox name="confirmOutsideServiceArea" label={t("LEADS.CONFIRM_OUTSIDE_AREA")} description={t("LEADS.CONFIRM_OUTSIDE_AREA_HINT")} />
        </ActionDialog>
      ) : null}

      {detail.mayEdit ? (
        <ActionDialog {...common} triggerVariant={variant("log")} triggerLabel={t("LEADS.LOG_ATTEMPT")} title={t("LEADS.LOG_ATTEMPT")} description={t("LEADS.LOG_ATTEMPT_HINT")} submitLabel={t("COMMON.SAVE")} action={logContactAttemptAction}>
          <input type="hidden" name="leadId" value={lead.id} />
          <input type="hidden" name="zone" value={timeZone} />
          <ChannelSelect id={`log-channel-${lead.id}`} t={t} />
          <OutcomeSelect id={`log-outcome-${lead.id}`} t={t} hint={t("LEADS.OUTCOME_HINT")} />
          <FollowUpFields idPrefix={`log-${lead.id}`} t={t} />
        </ActionDialog>
      ) : null}

      {detail.mayConvert ? (
        <ActionDialog {...common} triggerVariant={variant("convert")} triggerLabel={t("LEAD.CONVERT")} title={t("LEAD.CONVERT")} description={t("LEAD.CONVERT_HELP")} submitLabel={t("LEAD.CONVERT")} action={convertLeadAction}>
          <input type="hidden" name="leadId" value={lead.id} />
          <input type="hidden" name="zone" value={timeZone} />
          {!lead.jobTypeId ? <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">{t("LEADS.ERROR_NO_JOB_TYPE")}</p> : null}
          {detail.conversionTargets.length === 0 ? (
            <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">{t("LEADS.ERROR_NO_CUSTOMER")}</p>
          ) : (
            <AdminField label={t("LEADS.WHERE")} htmlFor={`convert-target-${lead.id}`} required hint={lead.customerId ? undefined : t("LEADS.WHERE_HINT")}>
              <Select
                id={`convert-target-${lead.id}`}
                name="target"
                required
                defaultValue={detail.conversionTargets.length === 1 ? `${detail.conversionTargets[0].customerId}|${detail.conversionTargets[0].addressId}` : undefined}
                placeholder={detail.conversionTargets.length === 1 ? undefined : t("LEADS.CHOOSE")}
                options={detail.conversionTargets.map((target) => ({ value: `${target.customerId}|${target.addressId}`, label: target.label }))}
              />
            </AdminField>
          )}
          <AdminField label={t("JOBS.WORK")} htmlFor={`convert-description-${lead.id}`}>
            <textarea id={`convert-description-${lead.id}`} name="description" maxLength={4000} rows={3} dir="auto" defaultValue={lead.requestedWork ?? ""} className="block w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink" />
          </AdminField>
          <AdminField label={t("LEAD.PRIORITY")} htmlFor={`convert-priority-${lead.id}`}>
            <Select id={`convert-priority-${lead.id}`} name="priority" defaultValue={lead.priority ?? "NORMAL"} options={PRIORITIES.map((priority) => ({ value: priority, label: t(`LEAD.PRIORITY_${priority}`) }))} />
          </AdminField>
          <div className="grid grid-cols-[1fr_6.5rem_6.5rem] gap-3">
            <AdminField label={t("LEADS.VISIT_DAY")} htmlFor={`convert-date-${lead.id}`} hint={t("LEADS.VISIT_HINT")}>
              <DatePicker id={`convert-date-${lead.id}`} name="date" />
            </AdminField>
            <AdminField label={t("JOBS.FROM")} htmlFor={`convert-from-${lead.id}`}>
              <TextInput id={`convert-from-${lead.id}`} name="from" type="time" />
            </AdminField>
            <AdminField label={t("JOBS.TO")} htmlFor={`convert-to-${lead.id}`}>
              <TextInput id={`convert-to-${lead.id}`} name="to" type="time" />
            </AdminField>
          </div>
        </ActionDialog>
      ) : null}
    </>
  );
}
