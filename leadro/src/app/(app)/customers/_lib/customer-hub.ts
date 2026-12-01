import type { LedgerBalance } from "@/lib/ledger-balances";
import type { JobStatusValue } from "@/lib/job-lifecycle";
import type { LeadStatusValue } from "@/lib/lead-lifecycle";
import { can } from "@/server/authz";
import type { Actor } from "@/server/core";
import { getCustomer, getCustomerHistory, historyQuerySchema, listDuplicateFlags, listDuplicatesQuerySchema, listNotes, listNotesQuerySchema } from "@/server/customers";
import { listFollowUps, listFollowUpsQuerySchema } from "@/server/follow-ups";
import { listJobs, listJobsQuerySchema } from "@/server/jobs";
import { getCustomerBalance } from "@/server/ledger";
import { listLeads, listLeadsQuerySchema } from "@/server/leads";
import { loadPeopleWithViewer } from "../../_lib/people";
import { loadForPage } from "../../admin/_lib/page-guard";

/**
 * The customer page's read model (§5.9 "customer hub"): the customer, their addresses, the jobs and leads the viewer may see
 * (`getCustomerHistory` decides, including the Customer Relations `customer_history` set), a payments summary only with
 * `finance_ledger.view`, notes, follow-ups and possible duplicates. Each part is read with the viewer's own actor; a part
 * the viewer may not read is `null` (the page says so or leaves it out), never guessed.
 */

const asString = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);
const asDate = (value: unknown): Date | null => (value instanceof Date ? value : typeof value === "string" ? new Date(value) : null);

export interface HubAddress {
  id: string;
  label: string | null;
  line1: string;
  line2: string | null;
  city: string;
  region: string;
  postalCode: string;
  accessInstructions: string | null;
  isPrimary: boolean;
}

export interface HubJob {
  id: string;
  number: number;
  status: JobStatusValue;
  title: string | null;
  /** Visit time (slot, else window), when the viewer may read the job itself. */
  when: Date | null;
  createdAt: Date;
  /** The jobs list can open it (the viewer reads the job through jobs.view, not only through the customer history). */
  openable: boolean;
}

export interface HubLead {
  id: string;
  number: number;
  status: LeadStatusValue;
  requestedWork: string | null;
  createdAt: Date;
}

export interface HubDuplicate {
  flagId: string;
  otherId: string;
  otherName: string | null;
  matchedOn: string[];
}

export interface CustomerHub {
  id: string;
  number: number | null;
  name: string | null;
  kind: string | null;
  phone: string | null;
  email: string | null;
  preferredLocale: string | null;
  preferredContactChannel: string | null;
  doNotContact: boolean;
  archived: boolean;
  addresses: HubAddress[];
  jobs: HubJob[] | null;
  leads: HubLead[] | null;
  /** Per currency; null when the viewer has no finance view (the section is then not shown at all). */
  balances: LedgerBalance[] | null;
  notes: Array<{ id: string; body: string; authorName: string | null; createdAt: Date }>;
  followUps: Array<{ id: string; title: string; dueAt: Date; overdue: boolean; status: string; assigneeName: string | null }> | null;
  duplicates: HubDuplicate[];
  mayEdit: boolean;
}

export async function loadCustomerHub(actor: Actor, customerId: string): Promise<{ denied: true } | { denied: false; hub: CustomerHub }> {
  const loaded = await loadForPage(() => getCustomer(actor, customerId));
  if (loaded.denied) return { denied: true };
  const customer = loaded.data;

  const [people, history, jobs, leads, finance, notes, followUps, flags, edit] = await Promise.all([
    loadPeopleWithViewer(actor),
    getCustomerHistory(actor, customerId, historyQuerySchema.parse({ limit: "50" })).catch(() => null),
    listJobs(actor, listJobsQuerySchema.parse({ customerId, limit: "50" })).catch(() => null),
    listLeads(actor, listLeadsQuerySchema.parse({ customerId, limit: "50", archived: "include" })).catch(() => null),
    can(actor, "finance_ledger.view"),
    listNotes(actor, customerId, listNotesQuerySchema.parse({ limit: "20" })).catch(() => null),
    listFollowUps(actor, listFollowUpsQuerySchema.parse({ targetType: "CUSTOMER", targetId: customerId, status: "open", limit: "20" })).catch(() => null),
    listDuplicateFlags(actor, listDuplicatesQuerySchema.parse({ customerId, limit: "10" })).catch(() => null),
    can(actor, "customers.edit"),
  ]);
  const balances = finance.allowed ? await getCustomerBalance(actor, customerId, {}).then((view) => view.balances).catch(() => []) : null;

  const jobById = new Map((jobs?.data ?? []).map((row) => [String(row.id), row]));
  const leadById = new Map((leads?.data ?? []).map((row) => [String(row.id), row]));

  const duplicates: HubDuplicate[] = [];
  for (const flag of flags?.data ?? []) {
    const otherId = String(flag.customerId) === customerId ? String(flag.otherCustomerId) : String(flag.customerId);
    const other = await getCustomer(actor, otherId).catch(() => null);
    duplicates.push({ flagId: String(flag.id), otherId, otherName: other ? asString(other.name) : null, matchedOn: Array.isArray(flag.matchedOn) ? (flag.matchedOn as string[]) : [] });
  }

  return {
    denied: false,
    hub: {
      id: customerId,
      number: typeof customer.number === "number" ? customer.number : null,
      name: asString(customer.name),
      kind: asString(customer.kind),
      phone: asString(customer.phone),
      email: asString(customer.email),
      preferredLocale: asString(customer.preferredLocale),
      preferredContactChannel: asString(customer.preferredContactChannel),
      doNotContact: customer.doNotContact === true,
      archived: Boolean(customer.archivedAt),
      addresses: ((customer.addresses as Array<Record<string, unknown>> | undefined) ?? []).map((raw) => ({
        id: String(raw.id),
        label: asString(raw.label),
        line1: String(raw.line1 ?? ""),
        line2: asString(raw.line2),
        city: String(raw.city ?? ""),
        region: String(raw.region ?? ""),
        postalCode: String(raw.postalCode ?? ""),
        accessInstructions: asString(raw.accessInstructions),
        isPrimary: raw.isPrimary === true,
      })),
      jobs:
        history && history.access.jobs
          ? history.jobs.map((entry) => {
              const row = jobById.get(entry.id);
              return {
                id: entry.id,
                number: entry.number,
                status: entry.status as JobStatusValue,
                title: row ? asString(row.title) : null,
                when: row ? (asDate(row.scheduledStart) ?? asDate(row.windowStart)) : null,
                createdAt: entry.createdAt,
                openable: Boolean(row),
              };
            })
          : null,
      leads:
        history && history.access.leads
          ? history.leads.map((entry) => ({
              id: entry.id,
              number: entry.number,
              status: entry.status as LeadStatusValue,
              requestedWork: asString(leadById.get(entry.id)?.requestedWork),
              createdAt: entry.createdAt,
            }))
          : null,
      balances,
      notes: (notes?.data ?? []).map((row) => ({
        id: String(row.id),
        body: String(row.body ?? ""),
        authorName: row.authorId ? (people.byUser.get(String(row.authorId)) ?? null) : null,
        createdAt: new Date(row.createdAt as string | Date),
      })),
      followUps: followUps
        ? followUps.data.map((row) => ({
            id: String(row.id),
            title: String(row.title ?? ""),
            dueAt: new Date(row.dueAt as string | Date),
            overdue: row.overdue === true,
            status: String(row.status),
            assigneeName: row.assigneeId ? (people.byEmployee.get(String(row.assigneeId)) ?? null) : null,
          }))
        : null,
      duplicates,
      mayEdit: edit.allowed && !customer.archivedAt,
    },
  };
}
