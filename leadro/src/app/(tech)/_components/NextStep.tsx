import { CheckCircleIcon, NavigationIcon, PlayIcon, TruckIcon, buttonClass, cx } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import type { JobRow } from "../../_lib/job-rows";
import { arrivedAction, onTheWayAction, startWorkAction } from "../tech/actions";
import { TechActionForm } from "./TechActionForm";

/**
 * THE big sun-yellow button of a visit: the one next step for its status (on my way → I've arrived → start work →
 * finish). Each step is the field service the job screen already calls; finishing needs the outcome, so outside the job
 * screen it is a link to it. Returns null when the visit has no next step (done, cancelled…).
 */
export function NextStep({ job, t, finishInline = false }: { job: JobRow; t: TranslateFn; finishInline?: boolean }) {
  const busy = t("TECH.WORKING_ON_IT");
  const hidden = { jobId: job.id };
  switch (job.status) {
    case "SCHEDULED":
    case "ASSIGNED":
      return <TechActionForm action={onTheWayAction} hidden={hidden} submitLabel={t("TECH.ACTION_ON_THE_WAY")} pendingLabel={busy} submitIcon={<TruckIcon width={20} height={20} />} />;
    case "EN_ROUTE":
      return <TechActionForm action={arrivedAction} hidden={hidden} withLocation submitLabel={t("TECH.ACTION_ARRIVED")} pendingLabel={busy} submitIcon={<NavigationIcon width={20} height={20} />} />;
    case "ARRIVED":
      return <TechActionForm action={startWorkAction} hidden={hidden} submitLabel={t("TECH.ACTION_START")} pendingLabel={busy} submitIcon={<PlayIcon width={20} height={20} />} />;
    case "IN_PROGRESS":
      return finishInline ? null : (
        <a href={`/tech/jobs/${job.id}#finish`} className={cx(buttonClass("primary", "lg"), "w-full")}>
          <CheckCircleIcon width={20} height={20} />
          {t("TECH.ACTION_FINISH")}
        </a>
      );
    default:
      return null;
  }
}
