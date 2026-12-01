import type { TranslateFn } from "@/lib/i18n";
import type { RecoveryStatusValue } from "@/lib/recovery-lifecycle";
import type { Actor } from "@/server/core";
import { getCustomer } from "@/server/customers";
import { getCase, listCases, listCasesQuerySchema } from "@/server/recovery";
import { listLostReasons, listLostReasonsQuerySchema } from "@/server/job-outcomes";
import { can } from "@/server/authz";
import { loadPeopleNames } from "../../../_lib/job-rows";
import { loadForPage } from "../../admin/_lib/page-guard";

/**
 * The recovery screens' read model (§9.3 - 9.7), built only from what `listCases` / `getCase` return to the viewer, plus
 * the customer's name and the lost reason's label. Money keeps its two kinds apart (§9.7): `confirmed` (recorded with the
 * recovery) and `estimate` (a guess); the screen labels which is which and never adds them.
 */

const asString = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);
const asDate = (value: unknown): Date | null => (value instanceof Date ? value : typeof value === "string" ? new Date(value) : null);
const asMinor = (value: unknown): bigint | null => (value === null || value === undefined ? null : BigInt(value as string | number | bigint));

export interface CaseRow {
  id: string;
  number: number | null;
  status: RecoveryStatusValue;
  priority: "LOW" | "NORMAL" | "HIGH" | "URGENT";
  priorityScore: number;
  customerId: string | null;
  customerName: string | null;
  jobId: string | null;
  lostReasonId: string | null;
  recommendation: string | null;
  assignedToId: string | null;
  outcomeAt: Date | null;
  presenceStatus: "AT_LOCATION" | "LEFT_LOCATION" | "UNKNOWN" | null;
  presenceReason: string | null;
  presenceAgeMinutes: number | null;
  currency: string;
  /** Confirmed recovered amount (a fact), when the case was recovered. */
  confirmedMinor: bigint | null;
  /** The estimate (employee-recorded, else the original visit's value): never revenue. */
  estimateMinor: bigint | null;
  attemptCount: number;
  lastAttemptAt: Date | null;
  nextStatuses: RecoveryStatusValue[];
}

const PRIORITY_RANK = { URGENT: 4, HIGH: 3, NORMAL: 2, LOW: 1 } as const;

export function toCaseRow(raw: Record<string, unknown>): CaseRow {
  const revenue = (raw.revenue ?? {}) as { confirmed?: { recoveredAmountMinor?: unknown } | null; estimated?: { estimatedValueMinor?: unknown; initialValueMinor?: unknown } };
  return {
    id: String(raw.id),
    number: typeof raw.number === "number" ? raw.number : null,
    status: String(raw.status) as RecoveryStatusValue,
    priority: (asString(raw.priority) ?? "NORMAL") as CaseRow["priority"],
    priorityScore: typeof raw.priorityScore === "number" ? raw.priorityScore : 0,
    customerId: asString(raw.customerId),
    customerName: null,
    jobId: asString(raw.jobId),
    lostReasonId: asString(raw.lostReasonId),
    recommendation: asString(raw.recommendation),
    assignedToId: asString(raw.assignedToId),
    outcomeAt: asDate(raw.outcomeAt),
    presenceStatus: (asString(raw.presenceStatus) as CaseRow["presenceStatus"]) ?? null,
    presenceReason: asString(raw.presenceReason),
    presenceAgeMinutes: typeof raw.presenceAgeMinutes === "number" ? raw.presenceAgeMinutes : null,
    currency: asString(raw.currency) ?? "USD",
    confirmedMinor: revenue.confirmed ? asMinor(revenue.confirmed.recoveredAmountMinor) : null,
    estimateMinor: asMinor(revenue.estimated?.estimatedValueMinor) ?? asMinor(revenue.estimated?.initialValueMinor),
    attemptCount: typeof raw.attemptCount === "number" ? raw.attemptCount : 0,
    lastAttemptAt: asDate(raw.lastAttemptAt),
    nextStatuses: Array.isArray(raw.nextStatuses) ? (raw.nextStatuses as RecoveryStatusValue[]) : [],
  };
}

/** Most urgent first: priority, then the rule's score, then the oldest outcome (it has waited longest). */
export function byPriority(a: CaseRow, b: CaseRow): number {
  return PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority] || b.priorityScore - a.priorityScore || (a.outcomeAt?.getTime() ?? 0) - (b.outcomeAt?.getTime() ?? 0);
}

/** Customer names for the rows on screen, read with the viewer's own `customers.view` (a hidden one stays null). */
export async function withCustomerNames(actor: Actor, rows: CaseRow[]): Promise<CaseRow[]> {
  const ids = [...new Set(rows.map((row) => row.customerId).filter((id): id is string => id !== null))];
  const names = new Map<string, string | null>(
    await Promise.all(ids.map(async (id): Promise<[string, string | null]> => [id, await getCustomer(actor, id).then((row) => asString(row.name)).catch(() => null)])),
  );
  return rows.map((row) => ({ ...row, customerName: row.customerId ? (names.get(row.customerId) ?? null) : null }));
}

/** Lost reasons by id, as a translated label (seeded codes have catalog texts; a tenant's own reason shows its name). */
export async function loadLostReasonLabels(actor: Actor, t: TranslateFn): Promise<Map<string, string>> {
  const rows = await listLostReasons(actor, listLostReasonsQuerySchema.parse({ includeInactive: "true" })).catch(() => []);
  return new Map(
    rows.map((row) => {
      const key = `TECH.LOST_REASON.${String(row.code).toUpperCase().replace(/-/g, "_")}`;
      const text = t(key);
      return [String(row.id), text === key ? String(row.name ?? "") : text];
    }),
  );
}

export async function loadOpenCases(actor: Actor, view: "open" | "mine" | "unassigned" | "closed") {
  const raw: Record<string, string> = { limit: "100", open: view === "closed" ? "false" : "true" };
  if (view === "mine") raw.assignedToId = "me";
  if (view === "unassigned") raw.assignedToId = "none";
  return loadForPage(() => listCases(actor, listCasesQuerySchema.parse(raw)));
}

export interface CaseAttempt {
  id: string;
  channel: string;
  outcome: string | null;
  notes: string | null;
  occurredAt: Date;
  employeeName: string | null;
}

export interface CaseDetail {
  row: CaseRow;
  attempts: CaseAttempt[];
  history: Array<{ id: string; to: string; reason: string | null; actorName: string | null; bySystem: boolean; at: Date }>;
  assigneeName: string | null;
  assignees: Array<{ id: string; name: string }>;
  viewerEmployeeId: string | null;
  mayEdit: boolean;
  mayAssign: boolean;
}

export async function loadCaseDetail(actor: Actor, caseId: string): Promise<CaseDetail | null> {
  const loaded = await loadForPage(() => getCase(actor, caseId)).catch(() => ({ denied: true as const }));
  if (loaded.denied) return null;
  const [row] = await withCustomerNames(actor, [toCaseRow(loaded.data)]);
  const [people, edit, assign] = await Promise.all([loadPeopleNames(actor), can(actor, "recovery.edit"), can(actor, "recovery.assign")]);
  const open = !["RECOVERED", "NOT_RECOVERED", "CLOSED"].includes(row.status);
  const assignees = [...people.byEmployee].map(([id, name]) => ({ id, name }));
  if (actor.employeeId && !people.byEmployee.has(actor.employeeId)) assignees.push({ id: actor.employeeId, name: "" });
  return {
    row,
    attempts: ((loaded.data.attempts as Array<Record<string, unknown>> | undefined) ?? []).map((attempt) => ({
      id: String(attempt.id),
      channel: String(attempt.channel),
      outcome: asString(attempt.outcome),
      notes: asString(attempt.notes),
      occurredAt: new Date(attempt.occurredAt as string | Date),
      employeeName: attempt.recordedById ? (people.byUser.get(String(attempt.recordedById)) ?? null) : null,
    })),
    history: ((loaded.data.statusHistory as Array<Record<string, unknown>> | undefined) ?? []).map((entry) => ({
      id: String(entry.id),
      to: String(entry.toStatus),
      reason: asString(entry.reason),
      actorName: entry.actorUserId ? (people.byUser.get(String(entry.actorUserId)) ?? null) : null,
      bySystem: entry.actorType === "SYSTEM" || !entry.actorUserId,
      at: new Date(entry.occurredAt as string | Date),
    })),
    assigneeName: row.assignedToId ? (people.byEmployee.get(row.assignedToId) ?? null) : null,
    assignees,
    viewerEmployeeId: actor.employeeId,
    mayEdit: edit.allowed && row.status !== "CLOSED",
    mayAssign: assign.allowed && open,
  };
}
