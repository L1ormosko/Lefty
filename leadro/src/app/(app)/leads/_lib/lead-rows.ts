import { isClosedStatus, type LeadStatusValue } from "@/lib/lead-lifecycle";
import type { Actor } from "@/server/core";
import { listLeadSources } from "@/server/leads";

/**
 * The leads screens' read model, built only from what `listLeads` / `getLead` / `listLeadSources` return to the viewer.
 * A field the viewer may not see stays null and the screen leaves it out; nothing is guessed.
 */

export interface LeadSourceFacts {
  name: string;
  /** `LeadSourceType` (shown through `LEAD.SOURCE_TYPE_*`, so the list reads in the viewer's language). */
  type: string;
}

export interface LeadRow {
  id: string;
  number: number | null;
  status: LeadStatusValue | null;
  priority: string | null;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  requestedWork: string | null;
  serviceCategory: string | null;
  sourceId: string | null;
  campaign: string | null;
  customerId: string | null;
  customerAddressId: string | null;
  jobTypeId: string | null;
  address: { line1: string | null; line2: string | null; city: string | null; region: string | null; postalCode: string | null };
  preferredWindowStart: Date | null;
  preferredWindowEnd: Date | null;
  preferredTimeNote: string | null;
  notes: string | null;
  nextFollowUpAt: Date | null;
  closedReason: string | null;
  ownerId: string | null;
  createdAt: Date | null;
  /** Statuses the viewer may request next (the service's `nextStatuses`; empty for a closed or archived lead). */
  nextStatuses: LeadStatusValue[];
}

const asString = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);
const asDate = (value: unknown): Date | null => (value instanceof Date ? value : typeof value === "string" ? new Date(value) : null);

export function toLeadRow(raw: Record<string, unknown>): LeadRow {
  return {
    id: String(raw.id),
    number: typeof raw.number === "number" ? raw.number : null,
    status: (asString(raw.status) as LeadStatusValue | null) ?? null,
    priority: asString(raw.priority),
    contactName: asString(raw.contactName),
    contactPhone: asString(raw.contactPhone),
    contactEmail: asString(raw.contactEmail),
    requestedWork: asString(raw.requestedWork),
    serviceCategory: asString(raw.serviceCategory),
    sourceId: asString(raw.sourceId),
    campaign: asString(raw.campaign),
    customerId: asString(raw.customerId),
    customerAddressId: asString(raw.customerAddressId),
    jobTypeId: asString(raw.jobTypeId),
    address: {
      line1: asString(raw.addressLine1),
      line2: asString(raw.addressLine2),
      city: asString(raw.addressCity),
      region: asString(raw.addressRegion),
      postalCode: asString(raw.addressPostalCode),
    },
    preferredWindowStart: asDate(raw.preferredWindowStart),
    preferredWindowEnd: asDate(raw.preferredWindowEnd),
    preferredTimeNote: asString(raw.preferredTimeNote),
    notes: asString(raw.notes),
    nextFollowUpAt: asDate(raw.nextFollowUpAt),
    closedReason: asString(raw.closedReason),
    ownerId: asString(raw.assignedEmployeeId),
    createdAt: asDate(raw.createdAt),
    nextStatuses: Array.isArray(raw.nextStatuses) ? (raw.nextStatuses as LeadStatusValue[]) : [],
  };
}

/** Lead sources by id (tenant configuration; empty when the viewer may not list them). */
export async function loadLeadSources(actor: Actor): Promise<Map<string, LeadSourceFacts>> {
  try {
    const rows = await listLeadSources(actor);
    return new Map(rows.map((row) => [String(row.id), { name: String(row.name ?? ""), type: String(row.type ?? "MANUAL") }]));
  } catch {
    return new Map();
  }
}

/** The name the lead is known by: the contact, else its number. */
export function leadName(row: LeadRow): string {
  return row.contactName ?? `#${row.number ?? "—"}`;
}

/** Whether the follow-up date has passed (open leads only: a closed lead has nothing due). */
export function isFollowUpDue(row: LeadRow, now: Date = new Date()): boolean {
  return row.nextFollowUpAt !== null && row.nextFollowUpAt.getTime() <= now.getTime() && !(row.status && isClosedStatus(row.status));
}
