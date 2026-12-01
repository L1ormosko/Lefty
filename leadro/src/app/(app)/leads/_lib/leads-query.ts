import { listLeadsQuerySchema } from "@/server/leads";
import { queryParam } from "../../admin/_lib/page-guard";

type ListLeadsQuery = ReturnType<typeof listLeadsQuerySchema.parse>;

/**
 * The leads list URL is its state: `queue` (new | unassigned | mine | due | all), `q`, `cursor` and `lead` (the open
 * drawer). Each queue is one `listLeads` query the service validates and scopes (§5.6 "lead queues").
 */

export const LEAD_QUEUES = ["new", "unassigned", "mine", "due", "all"] as const;
export type LeadQueue = (typeof LEAD_QUEUES)[number];

export interface LeadsFilters {
  queue: LeadQueue;
  q?: string;
  cursor?: string;
  lead?: string;
}

export type SearchParams = Record<string, string | string[] | undefined>;

export function readLeadFilters(params: SearchParams): LeadsFilters {
  const queue = LEAD_QUEUES.find((candidate) => candidate === queryParam(params, "queue")) ?? "new";
  return { queue, q: queryParam(params, "q"), cursor: queryParam(params, "cursor"), lead: queryParam(params, "lead") };
}

/** `/leads?...` with the given state (empty values and the default queue dropped). */
export function leadsHref(filters: Partial<LeadsFilters>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value && !(key === "queue" && value === "new")) query.set(key, value);
  const text = query.toString();
  return text ? `/leads?${text}` : "/leads";
}

/** Statuses in which a lead still waits for an owner (the "Unassigned" queue shows these only). */
export const WAITING_FOR_OWNER = ["NEW", "UNASSIGNED"];

/**
 * The service query of a queue. "Unassigned" asks for leads without an ACTIVE owner; closed leads (converted, lost …) have
 * no owner either, so the page keeps the two waiting statuses only. "Contact due" is the service's follow-up queue.
 */
export function toLeadsQuery(filters: LeadsFilters): ListLeadsQuery {
  const raw: Record<string, string> = { limit: "50" };
  if (filters.cursor) raw.cursor = filters.cursor;
  if (filters.q) raw.q = filters.q;
  if (filters.queue === "new") raw.status = "NEW";
  if (filters.queue === "unassigned") raw.assigned = "false";
  if (filters.queue === "mine") raw.assigneeEmployeeId = "me";
  if (filters.queue === "due") raw.followUpDue = "true";
  return listLeadsQuerySchema.parse(raw);
}
