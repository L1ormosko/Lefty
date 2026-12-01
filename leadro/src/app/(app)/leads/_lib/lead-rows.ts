import { isClosedStatus, type LeadStatusValue } from "@/lib/lead-lifecycle";
import type { Actor } from "@/server/core";
import { getCustomer } from "@/server/customers";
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
  /** The linked customer's facts (read with the viewer's own customers.view), for leads that came from a known customer. */
  customer: { name: string | null; phone: string | null; email: string | null; address: { line1: string; city: string; region: string; postalCode: string } | null } | null;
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
    customer: null,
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

/**
 * Fills `customer` for leads linked to a known customer (the rows on screen only), read with the viewer's own
 * `customers.view`: a lead that came from a customer often carries no contact of its own. A hidden customer stays null.
 */
export async function withCustomerFacts(actor: Actor, rows: LeadRow[]): Promise<LeadRow[]> {
  const ids = [...new Set(rows.map((row) => row.customerId).filter((id): id is string => id !== null))];
  const facts = new Map(
    await Promise.all(
      ids.map(async (id) => {
        const customer = await getCustomer(actor, id).catch(() => null);
        return [id, customer] as const;
      }),
    ),
  );
  return rows.map((row) => {
    const customer = row.customerId ? facts.get(row.customerId) : null;
    if (!customer) return row;
    const address = ((customer.addresses as Array<Record<string, unknown>> | undefined) ?? []).find((entry) => String(entry.id) === row.customerAddressId);
    return {
      ...row,
      customer: {
        name: asString(customer.name),
        phone: asString(customer.phone),
        email: asString(customer.email),
        address: address ? { line1: String(address.line1 ?? ""), city: String(address.city ?? ""), region: String(address.region ?? ""), postalCode: String(address.postalCode ?? "") } : null,
      },
    };
  });
}

/** The name the lead is known by: the contact, else its customer, else its number. */
export function leadName(row: LeadRow): string {
  return row.contactName ?? row.customer?.name ?? `#${row.number ?? "—"}`;
}

/** Whether the follow-up date has passed (open leads only: a closed lead has nothing due). */
export function isFollowUpDue(row: LeadRow, now: Date = new Date()): boolean {
  return row.nextFollowUpAt !== null && row.nextFollowUpAt.getTime() <= now.getTime() && !(row.status && isClosedStatus(row.status));
}
