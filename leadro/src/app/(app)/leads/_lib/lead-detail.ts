import { canTransitionLead, isClosedStatus, type LeadStatusValue } from "@/lib/lead-lifecycle";
import { can } from "@/server/authz";
import type { Actor } from "@/server/core";
import { getCustomer, listCustomers, listCustomersQuerySchema } from "@/server/customers";
import { listJobs, listJobsQuerySchema } from "@/server/jobs";
import { getLead, listInteractions, listInteractionsQuerySchema, listLeadDuplicateFlags, listLeadDuplicatesQuerySchema, listLeadStatusHistory } from "@/server/leads";
import { loadPeopleNames } from "../../../_lib/job-rows";
import { loadForPage } from "../../admin/_lib/page-guard";
import { loadLeadSources, toLeadRow, type LeadRow, type LeadSourceFacts } from "./lead-rows";

/**
 * What the lead drawer shows and which actions it OFFERS. Offering is a convenience read from the viewer's capabilities and
 * the status machine; every action is decided again by the leads service (permission, scope, §25.1 conflicts, the machine).
 */

export interface LeadInteraction {
  id: string;
  kind: "CONTACT_ATTEMPT" | "NOTE" | "CUSTOMER_MESSAGE" | "FOLLOW_UP";
  channel: string | null;
  outcome: string | null;
  body: string | null;
  occurredAt: Date;
  /** Open contact attempt (§25.1): no outcome recorded and not closed yet. */
  open: boolean;
  followUpAt: Date | null;
  authorName: string | null;
  /** The author is the viewer (their own open attempt is not a conflict). */
  byViewer: boolean;
}

export interface LeadStatusEntry {
  id: string;
  to: string;
  reason: string | null;
  bySystem: boolean;
  actorName: string | null;
  at: Date;
}

export interface LeadDuplicate {
  flagId: string;
  kind: "LEAD_LEAD" | "LEAD_CUSTOMER";
  matchedOn: string[];
  /** The other lead ("#14 · Brenda Collins") or the customer's name; null when the viewer may not read it. */
  otherLabel: string | null;
  otherHref: string | null;
  otherLeadId: string | null;
}

/** A customer + one of its service addresses the lead could become a job at. */
export interface ConversionTarget {
  customerId: string;
  addressId: string;
  label: string;
}

export interface LeadDetail {
  lead: LeadRow;
  source: LeadSourceFacts | null;
  ownerName: string | null;
  customerName: string | null;
  interactions: LeadInteraction[];
  history: LeadStatusEntry[];
  duplicates: LeadDuplicate[];
  /** The viewer's own employee record (offered as "Me"), when they have one. */
  viewerEmployeeId: string | null;
  /** Employees the viewer can hand the lead to (names they may see, plus themselves). */
  assignees: Array<{ id: string; name: string }>;
  /** An open contact attempt by someone other than the viewer: the §25.1 confirmation is needed to reassign. */
  othersOpenAttempt: boolean;
  mayEdit: boolean;
  mayAssign: boolean;
  /** Statuses offered in the status dialog (the service's `nextStatuses`; DUPLICATE only when a flagged lead can be named). */
  statusChoices: LeadStatusValue[];
  /** The lead can become a job now and the viewer may create jobs. */
  mayConvert: boolean;
  /** Where the job can go (the lead's customer, or customers that match it). Empty = link a customer first. */
  conversionTargets: ConversionTarget[];
  /** The job made from this lead, when it was converted and the viewer may see it. */
  convertedJob: { id: string; number: number | null } | null;
}

const asString = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);

async function addressTargets(actor: Actor, customerId: string, onlyAddressId: string | null): Promise<{ name: string | null; targets: ConversionTarget[] }> {
  try {
    const customer = await getCustomer(actor, customerId);
    const name = asString(customer.name);
    const addresses = ((customer.addresses as Array<Record<string, unknown>> | undefined) ?? []).filter((address) => !onlyAddressId || String(address.id) === onlyAddressId);
    return {
      name,
      targets: addresses.map((address) => ({
        customerId,
        addressId: String(address.id),
        label: [name, [asString(address.line1), asString(address.city)].filter(Boolean).join(", ")].filter(Boolean).join(" — "),
      })),
    };
  } catch {
    return { name: null, targets: [] };
  }
}

/** Null when the lead is missing or outside the viewer's scope (the service decided). */
export async function loadLeadDetail(actor: Actor, leadId: string): Promise<LeadDetail | null> {
  const loaded = await loadForPage(() => getLead(actor, leadId)).catch(() => ({ denied: true as const }));
  if (loaded.denied) return null;
  const lead = toLeadRow(loaded.data);

  const [people, sources, interactions, history, flags, edit, assign, createJobs] = await Promise.all([
    loadPeopleNames(actor),
    loadLeadSources(actor),
    listInteractions(actor, leadId, listInteractionsQuerySchema.parse({ limit: "50" })).catch(() => null),
    listLeadStatusHistory(actor, leadId).catch(() => []),
    listLeadDuplicateFlags(actor, listLeadDuplicatesQuerySchema.parse({ leadId, limit: "20" })).catch(() => null),
    can(actor, "leads.edit"),
    can(actor, "leads.assign"),
    can(actor, "jobs.create"),
  ]);

  const open = lead.status !== null && !isClosedStatus(lead.status);
  const interactionRows: LeadInteraction[] = (interactions?.data ?? []).map((row) => {
    const kind = String(row.kind) as LeadInteraction["kind"];
    return {
      id: String(row.id),
      kind,
      channel: asString(row.channel),
      outcome: asString(row.outcome),
      body: asString(row.body),
      occurredAt: new Date(row.occurredAt as string | Date),
      open: kind === "CONTACT_ATTEMPT" && !row.outcome && !row.closedAt,
      followUpAt: row.followUpAt ? new Date(row.followUpAt as string | Date) : null,
      authorName: row.authorId ? (people.byUser.get(String(row.authorId)) ?? null) : null,
      byViewer: row.authorId === actor.userId,
    };
  });

  // Duplicates: the other side is named only when the viewer may read it (the service already hid flags they may not see).
  const duplicates: LeadDuplicate[] = [];
  for (const flag of flags?.data ?? []) {
    const kind = String(flag.kind) as LeadDuplicate["kind"];
    const matchedOn = Array.isArray(flag.matchedOn) ? (flag.matchedOn as string[]) : [];
    if (kind === "LEAD_LEAD") {
      const otherId = String(flag.leadId) === leadId ? asString(flag.otherLeadId) : asString(flag.leadId);
      const other = otherId ? await getLead(actor, otherId).then(toLeadRow).catch(() => null) : null;
      duplicates.push({
        flagId: String(flag.id),
        kind,
        matchedOn,
        otherLabel: other ? `#${other.number ?? "—"} · ${other.contactName ?? ""}`.trim() : null,
        otherHref: otherId ? `/leads?queue=all&lead=${otherId}` : null,
        otherLeadId: otherId,
      });
    } else {
      const customerId = asString(flag.customerId);
      const customer = customerId ? await getCustomer(actor, customerId).catch(() => null) : null;
      duplicates.push({
        flagId: String(flag.id),
        kind,
        matchedOn,
        otherLabel: customer ? asString(customer.name) : null,
        otherHref: customerId ? `/customers/${customerId}` : null,
        otherLeadId: null,
      });
    }
  }

  // Where the job could go: the linked customer (and its chosen address, if any), else customers that match the lead.
  let customerName: string | null = null;
  let conversionTargets: ConversionTarget[] = [];
  if (lead.customerId) {
    const linked = await addressTargets(actor, lead.customerId, lead.customerAddressId);
    customerName = linked.name;
    conversionTargets = linked.targets;
  } else if (open) {
    const candidateIds = new Set(duplicates.filter((entry) => entry.kind === "LEAD_CUSTOMER").map((entry) => entry.otherHref?.split("/").pop() ?? ""));
    const term = lead.contactPhone ?? lead.contactName;
    if (term) {
      const found = await listCustomers(actor, listCustomersQuerySchema.parse({ q: term, limit: "5" })).catch(() => null);
      for (const row of found?.data ?? []) candidateIds.add(String(row.id));
    }
    for (const id of [...candidateIds].filter(Boolean).slice(0, 5)) conversionTargets.push(...(await addressTargets(actor, id, null)).targets);
  }

  let convertedJob: LeadDetail["convertedJob"] = null;
  if (lead.status === "CONVERTED" && lead.customerId) {
    const jobs = await listJobs(actor, listJobsQuerySchema.parse({ customerId: lead.customerId, limit: "50" })).catch(() => null);
    const job = jobs?.data.find((row) => row.leadId === leadId);
    if (job) convertedJob = { id: String(job.id), number: typeof job.number === "number" ? job.number : null };
  }

  const assignees = [...people.byEmployee].map(([id, name]) => ({ id, name }));
  if (actor.employeeId && !people.byEmployee.has(actor.employeeId)) assignees.push({ id: actor.employeeId, name: "" });
  const flaggedLead = duplicates.some((entry) => entry.kind === "LEAD_LEAD" && entry.otherLeadId);

  return {
    lead,
    source: lead.sourceId ? (sources.get(lead.sourceId) ?? null) : null,
    ownerName: lead.ownerId ? (people.byEmployee.get(lead.ownerId) ?? null) : null,
    customerName,
    interactions: interactionRows,
    history: (history as Array<Record<string, unknown>>).map((row) => ({
      id: String(row.id),
      to: String(row.toStatus),
      reason: asString(row.reason),
      bySystem: row.actorType === "SYSTEM" || !row.actorUserId,
      actorName: row.actorUserId ? (people.byUser.get(String(row.actorUserId)) ?? null) : null,
      at: new Date(row.occurredAt as string | Date),
    })),
    duplicates,
    assignees,
    viewerEmployeeId: actor.employeeId,
    othersOpenAttempt: interactionRows.some((entry) => entry.open && !entry.byViewer),
    mayEdit: edit.allowed && open,
    mayAssign: assign.allowed && open,
    statusChoices: edit.allowed ? lead.nextStatuses.filter((status) => status !== "DUPLICATE" || flaggedLead) : [],
    mayConvert: createJobs.allowed && open && lead.status !== null && canTransitionLead(lead.status, "CONVERTED"),
    conversionTargets,
    convertedJob,
  };
}
