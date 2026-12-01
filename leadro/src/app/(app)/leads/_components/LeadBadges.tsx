import { Pill, type PillTone } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import type { LeadStatusValue } from "@/lib/lead-lifecycle";

/**
 * How a lead's status reads (display only; the machine lives in `src/lib/lead-lifecycle.ts`): sun while it waits for an
 * owner (work to hand out, as on Home), a teal tint while someone works it, green once it became a job, grey when closed
 * without one. Always the word in the pill, never colour alone.
 */
const LEAD_PILL: Record<LeadStatusValue, PillTone> = {
  NEW: "field",
  UNASSIGNED: "field",
  ASSIGNED: "planned",
  CONTACT_ATTEMPTED: "planned",
  CONTACTED: "planned",
  QUALIFIED: "planned",
  SCHEDULED: "planned",
  DISPATCHED: "planned",
  CONVERTED: "done",
  LOST: "idle",
  DUPLICATE: "idle",
  CANCELLED: "idle",
};

export function leadPillTone(status: LeadStatusValue | null): PillTone {
  return status ? LEAD_PILL[status] : "idle";
}

export function LeadStatusPill({ status, t }: { status: LeadStatusValue | null; t: TranslateFn }) {
  if (!status) return null;
  return <Pill tone={leadPillTone(status)}>{t(`LEAD.STATUS_${status}`)}</Pill>;
}
