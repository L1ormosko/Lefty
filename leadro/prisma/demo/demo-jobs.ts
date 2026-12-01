import { randomUUID } from "node:crypto";
import { confirmArrival, startWork } from "../../src/server/arrival";
import type { Actor, RequestContext } from "../../src/server/core";
import { addAddress, createCustomer, listAddresses } from "../../src/server/customers";
import { withTenant } from "../../src/server/db";
import { recordJobOutcome } from "../../src/server/job-outcomes";
import { assignJob, createJob, rescheduleJob, transitionJob } from "../../src/server/jobs";
import { startOfLocalDay, localIsoDate, addDays } from "../../src/lib/zoned-time";
import { DEMO_CUSTOMER_NAMES, DEMO_TECHNICIANS, DEMO_JOB_TITLES, DEMO_STATES, JOB_TYPE_PRICE, TRADE_JOB_TYPES, type DemoBranch } from "./demo-spec";
import type { DemoTechnicianRecord, DemoWorld } from "./demo-world";

/**
 * DEMO ONLY. Customers and ~65 jobs across the last two days, today and the next four, driven through the real services
 * (create, assign, schedule, on the way, arrive, start, outcome) so every record and trail is valid. What a job's status is
 * depends on the clock: a slot that already ended is finished, one that is running is in progress, later ones are scheduled.
 */

const HOUR_MS = 3_600_000;
export const ctxOf = (actor: Actor): RequestContext => ({ correlationId: randomUUID(), actor, sourceApp: "SYSTEM" });

export interface DemoCustomer {
  id: string;
  addressId: string;
  branchKey: string;
  latitude: number;
  longitude: number;
}

export type PlannedState = "UNASSIGNED" | "SCHEDULED" | "EN_ROUTE" | "IN_PROGRESS" | "SOLD" | "NOT_SOLD";

export interface PlannedJob {
  branch: DemoBranch;
  technician: DemoTechnicianRecord | null;
  jobTypeCode: string;
  title: string;
  start: Date;
  end: Date;
  state: PlannedState;
  priority: "NORMAL" | "HIGH" | "URGENT";
  /** Minutes after the slot start the technician arrives (default 5; past the 2-hour window = a late arrival). */
  arriveAfterMinutes?: number;
}

export interface CreatedJob extends PlannedJob {
  id: string;
  customer: DemoCustomer;
}

const branches = (): DemoBranch[] => DEMO_STATES.flatMap((state) => state.branches);

/** A deterministic pseudo-random generator, so the demo looks the same on every machine. */
function seeded(seed: number) {
  let value = seed;
  return () => {
    value = (value * 1_103_515_245 + 12_345) % 2_147_483_648;
    return value / 2_147_483_648;
  };
}

/** About eight customers per branch, each with one home address a few km from the branch. */
export async function createDemoCustomers(world: DemoWorld): Promise<DemoCustomer[]> {
  const random = seeded(7);
  const all = branches();
  const customers: DemoCustomer[] = [];
  for (const [index, name] of DEMO_CUSTOMER_NAMES.entries()) {
    const branch = all[index % all.length];
    const orgUnitId = world.branchUnits.get(branch.key) as string;
    const latitude = Number((branch.center[0] + (random() - 0.5) * 0.12).toFixed(5));
    const longitude = Number((branch.center[1] + (random() - 0.5) * 0.12).toFixed(5));
    const isBusiness = /LLC|Clinic|Bakery|Offices/.test(name);
    const local = String(100 + index).padStart(3, "0").slice(-2);
    const created = await createCustomer(world.owner, ctxOf(world.owner), {
      kind: isBusiness ? "BUSINESS" : "INDIVIDUAL",
      name,
      email: `${name.toLowerCase().replace(/[^a-z]+/g, ".").replace(/^\.|\.$/g, "")}@example.com`,
      phone: `(${branch.state === "TX" ? "214" : "305"}) 555-01${local}`,
      orgUnitId,
      doNotContact: false,
      addresses: [],
    });
    const customerId = String(created.id);
    await addAddress(world.owner, ctxOf(world.owner), customerId, {
      label: isBusiness ? "Office" : "Home",
      line1: `${1100 + Math.floor(random() * 8800)} ${branch.streets[index % branch.streets.length]}`,
      city: branch.city,
      region: branch.state,
      postalCode: branch.postalCode,
      countryCode: "US",
      latitude,
      longitude,
      accessInstructions: index % 4 === 0 ? "Gate code 4512. Dog in the backyard." : undefined,
      orgUnitId,
    });
    const [address] = await listAddresses(world.owner, customerId);
    customers.push({ id: customerId, addressId: address.id, branchKey: branch.key, latitude, longitude });
  }
  return customers;
}

/** Local wall time `hour:minute` on `isoDate` in `zone`, as an instant. */
function at(isoDate: string, hour: number, zone: string): Date {
  return new Date(startOfLocalDay(isoDate, zone) + hour * HOUR_MS);
}

/** The state a job slot has at `now`: finished, running, about to start, or later. */
function stateFor(start: Date, end: Date, now: Date, finishedAs: "SOLD" | "NOT_SOLD"): PlannedState {
  if (end.getTime() <= now.getTime()) return finishedAs;
  if (start.getTime() <= now.getTime()) return "IN_PROGRESS";
  if (start.getTime() - now.getTime() <= HOUR_MS) return "EN_ROUTE";
  return "SCHEDULED";
}

/** A technician's stable seat in the demo spec (drives the fixed history pattern). */
const DEMO_TECHNICIAN_INDEX = (login: string): number => Math.max(0, DEMO_TECHNICIANS.findIndex((tech) => tech.login === login));

/** The schedule: per technician 2-3 jobs today, one on each of the last days, a few later this week; plus unassigned work. */
export function planDemoJobs(world: DemoWorld, now: Date = new Date()): PlannedJob[] {
  const random = seeded(11);
  const plan: PlannedJob[] = [];
  const pickType = (technician: DemoTechnicianRecord | null, index: number) => {
    const types = technician ? TRADE_JOB_TYPES[technician.trade] : ["ac-repair", "leak-repair", "appliance-service"];
    // Installations are long; keep them rare.
    const code = types[index % types.length] === "ac-install" && index % 3 !== 0 ? "ac-repair" : types[index % types.length];
    const titles = DEMO_JOB_TITLES[code];
    return { jobTypeCode: code, title: titles[Math.floor(random() * titles.length)] };
  };
  for (const branch of branches()) {
    const today = localIsoDate(now.getTime(), branch.timeZone);
    const crew = world.technicians.filter((tech) => tech.branchKey === branch.key);
    for (const [techIndex, technician] of crew.entries()) {
      const todaySlots = (techIndex % 2 === 0 ? [8, 11, 14] : [9, 12.5, 15.5]).slice(0, technician.trade === "electrical" ? 2 : 3);
      for (const [slotIndex, hour] of todaySlots.entries()) {
        const start = at(today, hour, branch.timeZone);
        const end = new Date(start.getTime() + 2 * HOUR_MS);
        const finishedAs = (techIndex + slotIndex) % 4 === 3 ? "NOT_SOLD" : "SOLD";
        let state = stateFor(start, end, now, finishedAs);
        // The second technician of each branch is running behind: their current visit has not started yet (late arrival).
        if (state === "IN_PROGRESS" && techIndex === 1) state = "EN_ROUTE";
        plan.push({ branch, technician, ...pickType(technician, techIndex + slotIndex), start, end, state, priority: slotIndex === 0 && techIndex === 1 ? "HIGH" : "NORMAL" });
      }
      for (const dayOffset of [-1, -2]) {
        if (dayOffset === -2 && techIndex % 2 === 1) continue;
        const start = at(addDays(today, dayOffset), 10 + techIndex, branch.timeZone);
        plan.push({ branch, technician, ...pickType(technician, techIndex - dayOffset), start, end: new Date(start.getTime() + 2 * HOUR_MS), state: dayOffset === -2 && techIndex === 0 ? "NOT_SOLD" : "SOLD", priority: "NORMAL" });
      }
      // UI wave 2b: the rest of the week's finished work (field events older than a week are refused, so the history stops at
      // six days), so finance, dashboards and published metrics have something to show. Some visits did not sell and some
      // arrivals were late (after the window), in a fixed pattern per technician.
      const seat = DEMO_TECHNICIAN_INDEX(technician.login);
      for (let day = 3; day <= 6; day += 1) {
        for (const slot of [0, 1]) {
          const start = at(addDays(today, -day), slot === 0 ? 8 : 14, branch.timeZone);
          const notSold = (day * 7 + seat * 3 + slot) % 4 === 0;
          const late = (day * 5 + seat * 2 + slot * 3) % (3 + (seat % 4)) === 0;
          plan.push({ branch, technician, ...pickType(technician, seat + day + slot), start, end: new Date(start.getTime() + 2 * HOUR_MS), state: notSold ? "NOT_SOLD" : "SOLD", priority: "NORMAL", arriveAfterMinutes: late ? 140 : 5 + ((day + seat) % 3) * 10 });
        }
      }
      if (techIndex % 2 === 1) continue;
      const later = at(addDays(today, 1 + techIndex), 9 + techIndex * 2, branch.timeZone);
      plan.push({ branch, technician, ...pickType(technician, techIndex + 5), start: later, end: new Date(later.getTime() + 2 * HOUR_MS), state: "SCHEDULED", priority: "NORMAL" });
    }
    // Unassigned work: one today (afternoon) and one tomorrow per branch; one urgent.
    for (const [index, dayOffset] of [0, 1].entries()) {
      const start = at(addDays(today, dayOffset), 13 + index * 3, branch.timeZone);
      plan.push({ branch, technician: null, ...pickType(null, index + branch.key.length), start, end: new Date(start.getTime() + 2 * HOUR_MS), state: "UNASSIGNED", priority: branch.key === "dallas" && index === 0 ? "URGENT" : index === 0 ? "HIGH" : "NORMAL" });
    }
  }
  return plan;
}

async function jobTypeIds(world: DemoWorld): Promise<Map<string, string>> {
  const rows = await withTenant(world.tenantId, (tx) => tx.jobType.findMany({ select: { id: true, code: true } }));
  return new Map(rows.map((row) => [row.code, row.id]));
}

/** Moves a job along the technician's real steps up to the planned state. Times are the planned ones (never in the future). */
async function workJob(job: CreatedJob, now: Date, lostReasonId: string): Promise<void> {
  const tech = job.technician;
  if (!tech) return;
  const ctx = ctxOf(tech.actor);
  const cap = (date: Date) => new Date(Math.min(date.getTime(), now.getTime() - 60_000));
  const leftAt = cap(new Date(job.start.getTime() - 25 * 60_000));
  await transitionJob(tech.actor, ctx, job.id, { toStatus: "EN_ROUTE", clientEventId: randomUUID(), occurredAt: leftAt });
  if (job.state === "EN_ROUTE") return;
  const arrivedAt = cap(new Date(job.start.getTime() + (job.arriveAfterMinutes ?? 5) * 60_000));
  await confirmArrival(tech.actor, ctx, job.id, {
    trigger: "TECHNICIAN",
    clientEventId: randomUUID(),
    occurredAt: arrivedAt,
    position: { latitude: job.customer.latitude, longitude: job.customer.longitude, accuracyM: 12, deviceTime: arrivedAt },
  });
  await startWork(tech.actor, ctx, job.id, { clientEventId: randomUUID(), occurredAt: cap(new Date(arrivedAt.getTime() + 5 * 60_000)) });
  if (job.state === "IN_PROGRESS") return;
  const price = BigInt(JOB_TYPE_PRICE[job.jobTypeCode] ?? 20_000);
  // A late arrival finishes later than planned (the work still takes its time).
  const finishedAt = cap(new Date(Math.max(job.end.getTime() - 15 * 60_000, arrivedAt.getTime() + 50 * 60_000)));
  if (job.state === "SOLD") {
    await recordJobOutcome(tech.actor, ctx, job.id, {
      outcome: "SOLD",
      quotedAmountMinor: price,
      approvedAmountMinor: price,
      chargedAmountMinor: price,
      collectedAmountMinor: price,
      paymentMethod: "CARD",
      paymentStatus: "PAID",
      notes: "Work completed and tested with the customer.",
      clientEventId: randomUUID(),
      occurredAt: finishedAt,
    });
  } else {
    await recordJobOutcome(tech.actor, ctx, job.id, {
      outcome: "NOT_SOLD",
      lostReasonId,
      quotedAmountMinor: price,
      notes: "Customer wants to compare quotes before deciding.",
      clientEventId: randomUUID(),
      occurredAt: finishedAt,
    });
  }
}

/** Creates every planned job and drives it to its planned state. */
export async function createDemoJobs(world: DemoWorld, customers: DemoCustomer[], plan: PlannedJob[], now: Date = new Date()): Promise<CreatedJob[]> {
  const types = await jobTypeIds(world);
  const lostReason = await withTenant(world.tenantId, (tx) => tx.lostReason.findFirstOrThrow({ where: { code: "customer-wants-to-think" }, select: { id: true } }));
  const perBranch = new Map<string, number>();
  const created: CreatedJob[] = [];
  for (const planned of plan) {
    const pool = customers.filter((customer) => customer.branchKey === planned.branch.key);
    const used = perBranch.get(planned.branch.key) ?? 0;
    perBranch.set(planned.branch.key, used + 1);
    const customer = pool[used % pool.length];
    const jobTypeId = types.get(planned.jobTypeCode);
    if (!jobTypeId) throw new Error(`Demo spec error: job type ${planned.jobTypeCode}`);
    const job = await createJob(world.owner, ctxOf(world.owner), {
      customerId: customer.id,
      serviceAddressId: customer.addressId,
      jobTypeId,
      origin: "MANUAL",
      title: planned.title,
      priority: planned.priority,
      appointmentWindow: { start: planned.start, end: planned.end },
      estimatedDurationMinutes: 90,
      timeZone: planned.branch.timeZone,
      quotedAmountMinor: BigInt(JOB_TYPE_PRICE[planned.jobTypeCode] ?? 20_000),
      currency: "USD",
    });
    const record: CreatedJob = { ...planned, id: String(job.id), customer };
    created.push(record);
    if (!planned.technician) continue;
    try {
      await assignJob(world.dispatcher, ctxOf(world.dispatcher), record.id, { employeeId: planned.technician.actor.employeeId as string });
    } catch (error) {
      // Say WHY (the eligibility codes) so a spec change that breaks eligibility is easy to fix.
      throw new Error(`Demo assignment failed for ${planned.technician.login} on ${planned.jobTypeCode}: ${JSON.stringify((error as { details?: unknown }).details ?? String(error))}`);
    }
    await rescheduleJob(world.dispatcher, ctxOf(world.dispatcher), record.id, { scheduledSlot: { start: planned.start, end: planned.end } });
    if (planned.state !== "SCHEDULED") await workJob(record, now, lostReason.id);
  }
  return created;
}
