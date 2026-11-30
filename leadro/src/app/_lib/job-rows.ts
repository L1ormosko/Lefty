import type { JobStatusValue } from "@/lib/job-lifecycle";
import type { Actor } from "@/server/core";
import { getCustomer } from "@/server/customers";
import { listEmployees } from "@/server/employees";

/**
 * The jobs screens' read model: what one job looks like on a list, a board or a card. Built ONLY from what the services
 * return to this viewer (`listJobs` / `getJob` rows, `getCustomer`, `listEmployees`), each called with the viewer's own
 * actor, so scope and field projection are the services' decisions. A field the viewer may not see stays `null`; the
 * screens then say "Hidden" or leave it out, never guess.
 */

export interface JobAddress {
  line1: string;
  line2: string | null;
  city: string;
  region: string;
  postalCode: string;
  accessInstructions: string | null;
}

export interface JobRow {
  id: string;
  number: number | null;
  title: string | null;
  status: JobStatusValue | null;
  priority: "LOW" | "NORMAL" | "HIGH" | "URGENT" | null;
  description: string | null;
  instructions: string | null;
  windowStart: Date | null;
  windowEnd: Date | null;
  scheduledStart: Date | null;
  scheduledEnd: Date | null;
  timeZone: string | null;
  orgUnitId: string | null;
  /** The job type, for its colour bar (display only). */
  jobTypeId: string | null;
  customerId: string | null;
  customerName: string | null;
  customerPhone: string | null;
  address: JobAddress | null;
  /** Employee ids of the ACTIVE assignments. */
  assigneeIds: string[];
  /** Their names where the viewer may see them. */
  assigneeNames: string[];
  /** The id of the ACTIVE assignment (the optimistic precondition of a reassignment), when there is one. */
  activeAssignmentId: string | null;
}

const asString = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);
const asDate = (value: unknown): Date | null => (value instanceof Date ? value : typeof value === "string" ? new Date(value) : null);

interface CustomerFacts {
  name: string | null;
  phone: string | null;
  addresses: Map<string, JobAddress>;
}

async function loadCustomers(actor: Actor, ids: string[]): Promise<Map<string, CustomerFacts>> {
  const entries = await Promise.all(
    ids.map(async (id): Promise<[string, CustomerFacts] | null> => {
      try {
        const customer = await getCustomer(actor, id);
        const addresses = new Map<string, JobAddress>();
        for (const raw of (customer.addresses as Array<Record<string, unknown>> | undefined) ?? []) {
          addresses.set(String(raw.id), {
            line1: String(raw.line1 ?? ""),
            line2: asString(raw.line2),
            city: String(raw.city ?? ""),
            region: String(raw.region ?? ""),
            postalCode: String(raw.postalCode ?? ""),
            accessInstructions: asString(raw.accessInstructions),
          });
        }
        return [id, { name: asString(customer.name), phone: asString(customer.phone), addresses }];
      } catch {
        // Outside the viewer's customer scope (or no customers.view): the job still shows, without customer facts.
        return null;
      }
    }),
  );
  return new Map(entries.filter((entry): entry is [string, CustomerFacts] => entry !== null));
}

/**
 * Employee id -> display name for everyone the viewer may see (one page of up to 200, enough for a branch network;
 * a larger company gets a search-driven picker later). Hidden names are simply absent.
 */
export async function loadEmployeeNames(actor: Actor): Promise<Map<string, string>> {
  return (await loadPeopleNames(actor)).byEmployee;
}

/** The same names keyed by employee id and by user id (trails name the USER who acted). */
export async function loadPeopleNames(actor: Actor): Promise<{ byEmployee: Map<string, string>; byUser: Map<string, string> }> {
  const byEmployee = new Map<string, string>();
  const byUser = new Map<string, string>();
  try {
    const page = await listEmployees(actor, { limit: 200, status: "ACTIVE" });
    for (const row of page.data) {
      const name = [asString(row.firstName), asString(row.lastName)].filter(Boolean).join(" ");
      if (!name) continue;
      byEmployee.set(String(row.id), name);
      if (asString(row.userId)) byUser.set(String(row.userId), name);
    }
  } catch {
    // No employees.view: names stay unknown and the screens say so.
  }
  return { byEmployee, byUser };
}

/** Turns service job rows into screen rows, resolving customer names / addresses and assignee names. */
export async function toJobRows(actor: Actor, jobs: Array<Record<string, unknown>>, employeeNames?: Map<string, string>): Promise<JobRow[]> {
  const customerIds = [...new Set(jobs.map((job) => asString(job.customerId)).filter((id): id is string => id !== null))];
  const [customers, names] = await Promise.all([loadCustomers(actor, customerIds), employeeNames ? Promise.resolve(employeeNames) : loadEmployeeNames(actor)]);
  return jobs.map((job) => {
    const assignments = (job.assignments as Array<Record<string, unknown>> | undefined) ?? [];
    const assigneeIds = assignments.map((assignment) => asString(assignment.employeeId)).filter((id): id is string => id !== null);
    const customer = customers.get(String(job.customerId ?? ""));
    return {
      id: String(job.id),
      number: typeof job.number === "number" ? job.number : null,
      title: asString(job.title),
      status: (asString(job.status) as JobStatusValue | null) ?? null,
      priority: (asString(job.priority) as JobRow["priority"]) ?? null,
      description: asString(job.description),
      instructions: asString(job.instructions),
      windowStart: asDate(job.appointmentWindowStart),
      windowEnd: asDate(job.appointmentWindowEnd),
      scheduledStart: asDate(job.scheduledStartAt),
      scheduledEnd: asDate(job.scheduledEndAt),
      timeZone: asString(job.timeZone),
      orgUnitId: asString(job.orgUnitId),
      jobTypeId: asString(job.jobTypeId),
      customerId: asString(job.customerId),
      customerName: customer?.name ?? null,
      customerPhone: customer?.phone ?? null,
      address: customer?.addresses.get(String(job.serviceAddressId ?? "")) ?? null,
      assigneeIds,
      assigneeNames: assigneeIds.map((id) => names.get(id)).filter((name): name is string => Boolean(name)),
      activeAssignmentId: asString(assignments[0]?.id),
    };
  });
}

/** The visit's start for display and sorting: the dispatcher's slot, else the customer's window. */
export const startOf = (row: JobRow): Date | null => row.scheduledStart ?? row.windowStart;
export const endOf = (row: JobRow): Date | null => row.scheduledEnd ?? row.windowEnd;

/** One line address for lists, and the query string for map/navigation links. */
export function addressLine(address: JobAddress | null): string | null {
  if (!address) return null;
  return [address.line1, address.city].filter(Boolean).join(", ");
}
export function addressQuery(address: JobAddress): string {
  return [address.line1, address.line2, address.city, address.region, address.postalCode].filter(Boolean).join(", ");
}
