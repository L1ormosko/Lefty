import { randomUUID } from "node:crypto";
import { localIsoDate, startOfLocalDay } from "../../src/lib/zoned-time";
import { withTenant } from "../../src/server/db";
import { generateRecommendation, updateDispatchSettings } from "../../src/server/dispatch";
import { requestAdjustment } from "../../src/server/finance-adjustments";
import { createLead } from "../../src/server/leads";
import { confirmOutcomeCharge, confirmOutcomeCollection } from "../../src/server/payments";
import { activateRule, createRule } from "../../src/server/recovery";
import { startShift } from "../../src/server/shifts";
import { DEMO_STATES } from "./demo-spec";
import { ctxOf, type CreatedJob } from "./demo-jobs";
import type { DemoWorld } from "./demo-world";

/**
 * DEMO ONLY. The rest of a working day: an active (normal-impact) recovery rule so "not sold" visits open recovery cases,
 * open shifts for technicians who are working, card payments for finished jobs, one adjustment waiting for approval, and
 * new leads. All through the services. Finally `backdateFinishedJobs` makes yesterday's work look like yesterday's.
 */

const HOUR_MS = 3_600_000;

/** Must run BEFORE the jobs: the engine reacts to outcomes as they are recorded. */
export async function activateDemoRecoveryRule(world: DemoWorld): Promise<void> {
  const rule = await createRule(world.owner, ctxOf(world.owner), {
    ruleKey: "demo-not-sold-call-back",
    name: "Call back customers who did not buy",
    description: "Demo rule: every visit reported as Not Sold opens a recovery case with a recommendation to call the customer.",
    priority: 100,
    trigger: "job.not_converted",
    conditions: { outcomes: ["NOT_SOLD"] },
    actions: [{ type: "create_case", priority: "NORMAL" }, { type: "recommend", code: "call_customer" }],
    cooldownMinutes: 0,
  });
  await activateRule(world.owner, ctxOf(world.owner), String(rule.id), { reason: "Demo seed" });
}

/** Technicians with work today who should already be on shift (started 07:30 local, at their branch). */
export async function startDemoShifts(world: DemoWorld, jobs: CreatedJob[], now: Date = new Date()): Promise<number> {
  let started = 0;
  for (const tech of world.technicians) {
    const branch = DEMO_STATES.flatMap((state) => state.branches).find((candidate) => candidate.key === tech.branchKey);
    if (!branch) continue;
    const today = localIsoDate(now.getTime(), branch.timeZone);
    const shiftStart = new Date(startOfLocalDay(today, branch.timeZone) + 7.5 * HOUR_MS);
    const worksToday = jobs.some((job) => job.technician?.login === tech.login && localIsoDate(job.start.getTime(), branch.timeZone) === today);
    // Started a shift only when it is already past 07:30 there; one technician per branch starts late (no shift yet).
    if (!worksToday || shiftStart.getTime() > now.getTime() || tech.login.endsWith("a")) continue;
    await startShift(tech.actor, ctxOf(tech.actor), {
      clientEventId: randomUUID(),
      occurredAt: shiftStart,
      position: { latitude: branch.center[0], longitude: branch.center[1], accuracyM: 20, deviceTime: shiftStart },
    });
    started += 1;
  }
  return started;
}

/**
 * Revenue of finished, sold jobs as the office books it: the charge the technician reported is confirmed (posted) and the
 * card payment recorded against the outcome. A few charges still wait for finance's confirmation and some jobs stay unpaid
 * (outstanding amounts are part of a real day), so reconciliation has honest exceptions.
 */
export async function recordDemoPayments(world: DemoWorld, jobs: CreatedJob[]): Promise<number> {
  let count = 0;
  for (const [index, job] of jobs.filter((candidate) => candidate.state === "SOLD").entries()) {
    const outcome = await withTenant(world.tenantId, (tx) => tx.jobOutcome.findFirst({ where: { jobId: job.id }, select: { id: true, chargedAmountMinor: true, collectedAmountMinor: true, occurredAt: true } }));
    if (!outcome?.chargedAmountMinor) continue;
    if (index % 9 === 8) continue; // waits for finance to confirm the charge
    await confirmOutcomeCharge(world.owner, ctxOf(world.owner), outcome.id, { expectedAmountMinor: outcome.chargedAmountMinor });
    if (index % 4 === 3 || !outcome.collectedAmountMinor) continue; // unpaid
    await confirmOutcomeCollection(world.owner, ctxOf(world.owner), outcome.id, { expectedAmountMinor: outcome.collectedAmountMinor, method: "CARD", reference: `DEMO-CARD-${1000 + index}` });
    count += 1;
  }
  return count;
}

/** One goodwill credit the manager asked for, waiting for a finance approver (an item in "needs attention"). */
export async function requestDemoAdjustment(world: DemoWorld, jobs: CreatedJob[]): Promise<void> {
  const job = jobs.find((candidate) => candidate.state === "SOLD");
  if (!job) return;
  await requestAdjustment(
    world.manager,
    ctxOf(world.manager),
    { jobId: job.id, amountMinor: -2_500n, currency: "USD", reasonCode: "goodwill_credit", reason: "Technician arrived late; $25 goodwill credit offered by phone." },
    randomUUID(),
  );
}

const LEADS = [
  { contactName: "Brenda Collins", contactPhone: "(214) 555-0180", requestedWork: "AC blowing warm air since yesterday", branch: "dallas", sourceCode: "website" },
  { contactName: "Omar Haddad", contactPhone: "(713) 555-0181", requestedWork: "Water heater replacement quote", branch: "houston", sourceCode: "phone" },
  { contactName: "Kelly Nguyen", contactPhone: "(512) 555-0182", requestedWork: "Annual HVAC maintenance plan", branch: "austin", sourceCode: "search-ads" },
  { contactName: "Luis Moreno", contactPhone: "(305) 555-0183", requestedWork: "Dishwasher leaking onto the floor", branch: "miami", sourceCode: "website" },
  { contactName: "Tanya Brooks", contactPhone: "(407) 555-0184", requestedWork: "Breaker keeps tripping in the kitchen", branch: "orlando", sourceCode: "partner-crm" },
  { contactName: "Ivan Petrov", contactPhone: "(214) 555-0185", requestedWork: "New thermostat installation", branch: "dallas", sourceCode: "phone" },
];

export async function createDemoLeads(world: DemoWorld): Promise<number> {
  for (const lead of LEADS) {
    const branch = DEMO_STATES.flatMap((state) => state.branches).find((candidate) => candidate.key === lead.branch);
    await createLead(world.leadOps, ctxOf(world.leadOps), {
      priority: "NORMAL",
      currency: "USD",
      contactName: lead.contactName,
      contactPhone: lead.contactPhone,
      requestedWork: lead.requestedWork,
      addressCity: branch?.city,
      addressRegion: branch?.state,
      sourceCode: lead.sourceCode,
      orgUnitId: world.branchUnits.get(lead.branch),
    });
  }
  return LEADS.length;
}

/**
 * The services stamp `startedAt` / `completedAt` with the server clock. For work planned on EARLIER days that would make
 * yesterday's visits look finished today, so the demo moves those stamps back to the planned times (demo data only).
 */
export async function backdateFinishedJobs(world: DemoWorld, jobs: CreatedJob[], now: Date = new Date()): Promise<number> {
  const earlier = jobs.filter((job) => (job.state === "SOLD" || job.state === "NOT_SOLD") && job.end.getTime() < now.getTime());
  await withTenant(world.tenantId, async (tx) => {
    for (const job of earlier) {
      const completedAt = new Date(job.end.getTime() - 15 * 60_000);
      await tx.job.update({ where: { id: job.id }, data: { startedAt: new Date(job.start.getTime() + 10 * 60_000), completedAt, statusChangedAt: completedAt } });
    }
  });
  return earlier.length;
}

/** Assisted dispatch (rule-based ranking, a person approves) with a recommendation ready for every unassigned job. */
export async function prepareDemoDispatch(world: DemoWorld, jobs: CreatedJob[]): Promise<number> {
  await updateDispatchSettings(world.owner, ctxOf(world.owner), { mode: "AI_ASSISTED" });
  const waiting = jobs.filter((job) => job.state === "UNASSIGNED");
  for (const job of waiting) await generateRecommendation(world.dispatcher, ctxOf(world.dispatcher), job.id);
  return waiting.length;
}
