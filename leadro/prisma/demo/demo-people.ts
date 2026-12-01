import { randomUUID } from "node:crypto";
import { addDays, localIsoDate } from "../../src/lib/zoned-time";
import { decideApprovalRequest, listApprovalQueue } from "../../src/server/approvals";
import { createCoachingRecord } from "../../src/server/coaching";
import { raiseDataChallenge } from "../../src/server/data-challenges";
import { activatePlan, addAction, addGoal, createPlan } from "../../src/server/development";
import { markChargebackLost, raiseManualFlag, recordChargeback, requestAdjustment, requestChargebackWriteOff, requestRefund } from "../../src/server/finance-adjustments";
import { listMaterials, proposeCostVersion } from "../../src/server/materials";
import { listPayments } from "../../src/server/payments";
import { computeMetricValues, createDefinition, listOwnCurrentValues, submitDefinition } from "../../src/server/performance";
import { assignReconciliationException, listReconciliationExceptions, startReconciliationRun } from "../../src/server/reconciliation";
import { assignTraining, createCourse, listOwnRecords, recordCompletion, verifyRecord } from "../../src/server/training";
import { DEMO_TIME_ZONE } from "./demo-spec";
import { ctxOf, type CreatedJob } from "./demo-jobs";
import type { DemoWorld } from "./demo-world";

/**
 * DEMO ONLY (UI wave 2b). Content for the finance, team and self-service screens, all through the services with the people
 * who would do it: refunds, adjustments, a chargeback write-off and a material cost change waiting in the finance queue
 * (requested by someone else than the approver), a reconciliation run with its exceptions, a review flag; HR's training
 * catalog with assignments and verified completions (one expiring soon); two published performance metrics (HR authors, the
 * Owner approves and computes); a shared coaching note, an active development plan and an employee's challenge.
 */

const DAY_MS = 86_400_000;

export async function seedDemoFinance(world: DemoWorld, jobs: CreatedJob[]): Promise<void> {
  const sold = jobs.filter((job) => job.state === "SOLD");
  // Refunds: a partial goodwill refund asked by the controller (waits for an approver), one asked by the director.
  const payments = (await listPayments(world.finance, { limit: 30, status: "RECEIVED" })).data;
  const [first, second, third] = payments;
  if (first) await requestRefund(world.finance2, ctxOf(world.finance2), { paymentId: first.id, amountMinor: 4_500n, reason: "Customer was charged for a filter that was not replaced." }, randomUUID());
  if (second) await requestRefund(world.finance, ctxOf(world.finance), { paymentId: second.id, amountMinor: 2_000n, reason: "Duplicate trip fee on the invoice." }, randomUUID());
  // A billing correction asked by the controller, a large one by the manager (two approvers needed).
  if (sold[3]) await requestAdjustment(world.finance2, ctxOf(world.finance2), { jobId: sold[3].id, amountMinor: 3_750n, currency: "USD", reasonCode: "billing_correction", reason: "Extra hour of labor was not billed." }, randomUUID());
  if (sold[6]) await requestAdjustment(world.manager, ctxOf(world.manager), { jobId: sold[6].id, amountMinor: -120_000n, currency: "USD", reasonCode: "price_change", reason: "Installation price matched to the written quote." }, randomUUID());
  // A chargeback the customer's bank won: written off with two approvals.
  if (third) {
    const { chargeback } = await recordChargeback(world.finance2, ctxOf(world.finance2), { paymentId: third.id, amountMinor: third.amountMinor, reasonCode: "10.4", notes: "Card-not-present dispute." }, randomUUID());
    await markChargebackLost(world.finance2, ctxOf(world.finance2), chargeback.id, { notes: "The bank decided for the cardholder." });
    await requestChargebackWriteOff(world.finance2, ctxOf(world.finance2), chargeback.id, { reason: "Dispute lost; the amount is not recoverable." });
  }
  // A supplier raised a material price: the Owner proposes the new cost, Finance approves it.
  const material = (await listMaterials(world.owner, { limit: 1, includeArchived: false })).data[0];
  if (material) {
    await proposeCostVersion(world.owner, ctxOf(world.owner), String(material.id), { unitCostMinor: 465n, currency: "USD", effectiveFrom: new Date(Date.now() + DAY_MS), note: "Supplier price list of December." });
  }
  // The last four weeks reconciled: unpaid sold visits become exceptions; one goes to the controller.
  const today = localIsoDate(Date.now(), DEMO_TIME_ZONE);
  await startReconciliationRun(world.finance, ctxOf(world.finance), { currency: "USD", periodStart: new Date(`${addDays(today, -28)}T06:00:00Z`), periodEnd: new Date(Date.now() - 60_000), legalEntityId: null });
  const exceptions = (await listReconciliationExceptions(world.finance, { state: "unresolved", limit: 5 })).data;
  if (exceptions[0]) await assignReconciliationException(world.finance, ctxOf(world.finance), exceptions[0].id, { assignedToId: world.finance2.userId, note: "Please call the customer about the open balance." });
  // A person flags a job for finance review.
  if (sold[9]) await raiseManualFlag(world.owner, ctxOf(world.owner), { jobId: sold[9].id, note: "Customer says they paid in cash on site; check the collection." }, randomUUID());
}

/** Courses HR runs (validity in days; omitted = does not expire). */
const COURSES = [
  { code: "epa-608-refresher", name: "EPA 608 refresher", category: "Compliance", validityDays: 730 },
  { code: "ladder-safety", name: "Ladder and fall safety", category: "Safety", validityDays: 365 },
  { code: "customer-conversations", name: "Explaining options to customers", category: "Customer care" },
  { code: "nfpa-70e", name: "Electrical safety (NFPA 70E)", category: "Safety", validityDays: 1095 },
];

export async function seedDemoTeam(world: DemoWorld): Promise<void> {
  const hr = world.hr;
  const courses = [];
  for (const course of COURSES) courses.push(await createCourse(hr, ctxOf(hr), course));
  const [epa, ladder, conversations, nfpa] = courses;
  const today = localIsoDate(Date.now(), DEMO_TIME_ZONE);
  for (const [index, tech] of world.technicians.entries()) {
    const employeeId = tech.actor.employeeId as string;
    // Completed and verified: ladder safety for everyone (one finished almost a year ago: expiring soon).
    const daysAgo = index === 0 ? 350 : 30 + index * 9;
    const record = await recordCompletion(hr, ctxOf(hr), { employeeId, courseId: ladder.id, completedAt: new Date(Date.now() - daysAgo * DAY_MS), evidence: { reference: `LS-${2400 + index}` } });
    await verifyRecord(world.owner, ctxOf(world.owner), record.id);
    if (tech.trade !== "electrical") await assignTraining(hr, ctxOf(hr), { employeeId, courseId: epa.id, dueDate: addDays(today, 10 + index * 3) });
    else await assignTraining(hr, ctxOf(hr), { employeeId, courseId: nfpa.id, dueDate: addDays(today, 21) });
    if (index % 3 === 0) await assignTraining(hr, ctxOf(hr), { employeeId, courseId: conversations.id, dueDate: addDays(today, 30), note: "Part of the sales development plan." });
  }
}

/** Two metrics, published through the approval engine and computed for the last 28 days. */
export async function seedDemoMetrics(world: DemoWorld): Promise<void> {
  const hr = world.hr;
  const definitions = [
    await createDefinition(hr, ctxOf(hr), { key: "on_time_arrival", kind: "ON_TIME_ARRIVAL", name: "On-time arrival", params: { breakdown: "JOB_CATEGORY" }, minSample: 3 }),
    await createDefinition(hr, ctxOf(hr), { key: "visit_conversion", kind: "OUTCOME_CONVERSION", name: "Visits sold", params: { breakdown: "JOB_CATEGORY" }, minSample: 3 }),
  ];
  for (const definition of definitions) await submitDefinition(hr, ctxOf(hr), String(definition.id), { reason: "Agreed with the operations managers." });
  const queue = await listApprovalQueue(world.owner, { subjectType: "PERFORMANCE_METRIC_DEFINITION", limit: 10 });
  for (const request of queue.data) await decideApprovalRequest(world.owner, ctxOf(world.owner), String(request.id), { decision: "APPROVE", comment: "Approved for development use." });
  const today = localIsoDate(Date.now(), DEMO_TIME_ZONE);
  for (const definition of definitions) {
    await computeMetricValues(world.owner, ctxOf(world.owner), String(definition.id), { periodStart: addDays(today, -27), periodEnd: addDays(today, 1) });
  }
}

/** A shared coaching note, an active plan and an employee's challenge of one of their own records. */
export async function seedDemoDevelopment(world: DemoWorld): Promise<void> {
  const tech = world.technicians.find((candidate) => candidate.login === "tech.james") ?? world.technicians[0];
  if (!tech) return;
  const employeeId = tech.actor.employeeId as string;
  await createCoachingRecord(world.manager, ctxOf(world.manager), {
    employeeId,
    body: "Great feedback from Maple Street Bakery. Next step: walk customers through the two repair options before quoting.",
    occurredAt: new Date(Date.now() - 4 * DAY_MS),
    shareWithEmployee: true,
  });
  await createCoachingRecord(world.manager, ctxOf(world.manager), { employeeId, body: "Private: check in about the late arrivals on Tuesdays (traffic on I-35).", occurredAt: new Date(Date.now() - 2 * DAY_MS) });
  const today = localIsoDate(Date.now(), DEMO_TIME_ZONE);
  const plan = await createPlan(world.manager, ctxOf(world.manager), { employeeId, title: "Grow into a lead HVAC technician", summary: "Six months: installations on his own, and clearer options for customers.", periodStart: addDays(today, -14), periodEnd: addDays(today, 166) });
  await addGoal(world.manager, ctxOf(world.manager), plan.id, { title: "Lead three installations without a senior on site", targetDate: addDays(today, 90) });
  await addAction(world.manager, ctxOf(world.manager), plan.id, { kind: "COACHING", description: "Ride-along with Lucas on two installations.", dueDate: addDays(today, 30) });
  await activatePlan(world.manager, ctxOf(world.manager), plan.id);

  // The technician challenges one of their own records (a training completion date).
  const records = (await listOwnRecords(tech.actor, { limit: 5 })).data;
  if (records[0]) {
    await raiseDataChallenge(tech.actor, ctxOf(tech.actor), { targetType: "TRAINING_RECORD", targetId: records[0].id, statement: "I finished the ladder course a week earlier; the certificate shows the right date." });
  }
  // And one metric value of another technician is challenged (the HR queue then has two kinds).
  const other = world.technicians.find((candidate) => candidate.login === "tech.sofia");
  if (other) {
    const values = await listOwnCurrentValues(other.actor, { enoughDataOnly: false });
    const value = values.find((entry) => entry.definitionStatus === "PUBLISHED");
    if (value) await raiseDataChallenge(other.actor, ctxOf(other.actor), { targetType: "PERFORMANCE_METRIC_VALUE", targetId: String(value.id), statement: "Two of these visits were reassigned to me after the window had already started." });
  }
}
