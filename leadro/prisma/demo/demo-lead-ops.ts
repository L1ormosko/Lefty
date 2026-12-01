import { randomUUID } from "node:crypto";
import type { Actor } from "../../src/server/core";
import { addNote, createCustomer, getCustomer, updateCustomer } from "../../src/server/customers";
import { withTenant } from "../../src/server/db";
import { createFollowUp } from "../../src/server/follow-ups";
import { assignLead, changeLeadStatus, createInteraction, createLead, listLeads, listLeadsQuerySchema } from "../../src/server/leads";
import { assignCase, listCases, listCasesQuerySchema, recordAttempt, recoverCase, updateCase } from "../../src/server/recovery";
import { DEMO_CUSTOMER_NAMES } from "./demo-spec";
import { ctxOf, type DemoCustomer } from "./demo-jobs";
import type { DemoWorld } from "./demo-world";

/**
 * DEMO ONLY (UI wave 2a). A Lead Operations morning on top of the demo day, all through the services: leads that came from
 * known customers, owners, calls with their outcomes (one still on the phone), a lead that is ready to become a job, two
 * possible duplicates, recovery cases being worked (attempts, an estimate, one recovered), follow-up tasks for the lead
 * desk and the manager, customer notes, a preferred language and a duplicate customer. Finally the leads' `createdAt` is
 * moved back over the last two days (the service stamps the server clock; demo data only, audit rows untouched), so
 * "Received" reads like a real queue.
 */

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

async function jobTypeId(world: DemoWorld, code: string): Promise<string> {
  const row = await withTenant(world.tenantId, (tx) => tx.jobType.findFirstOrThrow({ where: { code }, select: { id: true } }));
  return row.id;
}

const nameOf = (customers: DemoCustomer[], name: string): DemoCustomer => customers[DEMO_CUSTOMER_NAMES.indexOf(name)];

export async function createDemoLeadWork(world: DemoWorld, customers: DemoCustomer[], now: Date = new Date()): Promise<{ leads: number; tasks: number }> {
  const priya = world.leadOps;
  const rachel = world.manager;
  const ago = (minutes: number) => new Date(now.getTime() - minutes * MINUTE_MS);
  const inMinutes = (minutes: number) => new Date(now.getTime() + minutes * MINUTE_MS);
  const backdate: Array<[string, Date]> = [];

  // Leads from customers we already know (linked, with their address and the job type the intake chose).
  const known = async (customerName: string, code: string, requestedWork: string, sourceCode: string, createdMinutesAgo: number) => {
    const customer = nameOf(customers, customerName);
    const lead = await createLead(priya, ctxOf(priya), {
      priority: "NORMAL",
      currency: "USD",
      customerId: customer.id,
      customerAddressId: customer.addressId,
      jobTypeId: await jobTypeId(world, code),
      requestedWork,
      sourceCode,
      orgUnitId: world.branchUnits.get(customer.branchKey),
    });
    const id = String(lead.data.id);
    backdate.push([id, ago(createdMinutesAgo)]);
    return id;
  };

  // 1. Ready to become a job: reached yesterday, qualified, owned by Priya.
  const ready = await known("Megan Sullivan", "ac-repair", "Upstairs AC cycles on and off every few minutes", "website", 26 * 60);
  await assignLead(rachel, ctxOf(rachel), ready, { employeeId: priya.employeeId as string, confirmOpenContactAttempt: false, confirmOutsideServiceArea: false });
  await createInteraction(priya, ctxOf(priya), ready, { kind: "CONTACT_ATTEMPT", channel: "PHONE", outcome: "NO_ANSWER", occurredAt: ago(25 * 60) });
  await createInteraction(priya, ctxOf(priya), ready, {
    kind: "CONTACT_ATTEMPT",
    channel: "PHONE",
    outcome: "REACHED",
    body: "Spoke with Megan. Available Thursday morning; prefers a call 30 minutes before arrival.",
    occurredAt: ago(3 * 60),
  });
  await changeLeadStatus(priya, ctxOf(priya), ready, { status: "QUALIFIED" });

  // 2. Rachel's call that went to voicemail; the follow-up time has passed (the "Contact due" queue).
  const due = await known("Carlos Mendoza", "leak-repair", "Water stain spreading on the kitchen ceiling", "phone", 20 * 60);
  await assignLead(rachel, ctxOf(rachel), due, { employeeId: rachel.employeeId as string, confirmOpenContactAttempt: false, confirmOutsideServiceArea: false });
  await createInteraction(rachel, ctxOf(rachel), due, { kind: "CONTACT_ATTEMPT", channel: "PHONE", outcome: "VOICEMAIL", body: "Left a voicemail with our number.", occurredAt: ago(4 * 60), followUpAt: ago(40) });

  // 3. Priya is on the phone right now (an open attempt, §25.1): reassigning it asks for a confirmation.
  const onCall = await known("Natalie Rivera", "seasonal-inspection", "Pre-winter furnace check before the cold front", "search-ads", 5 * 60);
  await assignLead(rachel, ctxOf(rachel), onCall, { employeeId: priya.employeeId as string, confirmOpenContactAttempt: false, confirmOutsideServiceArea: false });
  await createInteraction(priya, ctxOf(priya), onCall, { kind: "CONTACT_ATTEMPT", channel: "PHONE", occurredAt: ago(4) });

  // 4. A lead whose phone matches a customer we know (flagged, not linked) and one that repeats a lead from this morning.
  const matchName = "Isabel Torres";
  const match = await getCustomer(world.owner, nameOf(customers, matchName).id);
  const flagged = await createLead(priya, ctxOf(priya), {
    priority: "HIGH",
    currency: "USD",
    contactName: "Isabel T.",
    contactPhone: String(match.phone),
    requestedWork: "Second AC unit not cooling the bedrooms",
    sourceCode: "website",
    orgUnitId: world.branchUnits.get(nameOf(customers, matchName).branchKey),
  });
  backdate.push([String(flagged.data.id), ago(35)]);
  const repeat = await createLead(priya, ctxOf(priya), {
    priority: "NORMAL",
    currency: "USD",
    contactName: "Brenda Collins",
    contactPhone: "(214) 555-0180",
    requestedWork: "Following up on my AC request from this morning",
    sourceCode: "phone",
    orgUnitId: world.branchUnits.get("dallas"),
  });
  backdate.push([String(repeat.data.id), ago(12)]);

  // 5. The leads that arrived today (createDemoLeads): spread their arrival over the morning; one owned, one lost.
  const todays = (await listLeads(priya, listLeadsQuerySchema.parse({ status: "NEW", limit: "50" }))).data.filter((row) => ![flagged.data.id, repeat.data.id].includes(row.id as string));
  for (const [index, row] of todays.entries()) backdate.push([String(row.id), ago(50 + index * 55)]);
  const ivan = todays.find((row) => row.contactName === "Ivan Petrov");
  if (ivan) {
    await assignLead(priya, ctxOf(priya), String(ivan.id), { employeeId: priya.employeeId as string, confirmOpenContactAttempt: false, confirmOutsideServiceArea: false });
    await createInteraction(priya, ctxOf(priya), String(ivan.id), { kind: "CONTACT_ATTEMPT", channel: "SMS", outcome: "CALLBACK_REQUESTED", body: "Asked us to call after 2 pm.", occurredAt: ago(30), followUpAt: inMinutes(4 * 60) });
  }
  const lost = await known("Brian Walsh", "ac-install", "Quote for a new central AC system", "partner-crm", 46 * 60);
  await assignLead(priya, ctxOf(priya), lost, { employeeId: priya.employeeId as string, confirmOpenContactAttempt: false, confirmOutsideServiceArea: false });
  await createInteraction(priya, ctxOf(priya), lost, { kind: "CONTACT_ATTEMPT", channel: "PHONE", outcome: "DECLINED", occurredAt: ago(24 * 60) });
  await changeLeadStatus(priya, ctxOf(priya), lost, { status: "LOST", reason: "Went with the installer their builder recommended." });

  await withTenant(world.tenantId, async (tx) => {
    for (const [id, createdAt] of backdate) await tx.lead.update({ where: { id }, data: { createdAt } });
  });

  // Recovery: Priya works the open cases (assignment, attempts, an estimate); one is already recovered.
  const cases = (await listCases(priya, listCasesQuerySchema.parse({ open: "true", limit: "50" }))).data;
  for (const [index, item] of cases.entries()) {
    const caseId = String(item.id);
    if (index === 0) {
      await assignCase(priya, ctxOf(priya), caseId, { assigneeId: priya.employeeId as string });
      await recordAttempt(priya, ctxOf(priya), caseId, { channel: "PHONE", outcome: "REACHED", notes: "Customer wants a second quote in writing before deciding.", occurredAt: ago(90) });
      await updateCase(priya, ctxOf(priya), caseId, { estimatedValueMinor: 64_000n, priority: "HIGH" });
    } else if (index === 1) {
      await assignCase(priya, ctxOf(priya), caseId, { assigneeId: priya.employeeId as string });
      await recordAttempt(priya, ctxOf(priya), caseId, { channel: "PHONE", outcome: "NO_ANSWER", occurredAt: ago(45) });
    } else if (index === 2) {
      await assignCase(priya, ctxOf(priya), caseId, { assigneeId: priya.employeeId as string });
      await recordAttempt(priya, ctxOf(priya), caseId, { channel: "PHONE", outcome: "REACHED", notes: "Agreed to go ahead with the repair next week.", occurredAt: ago(150) });
      await recoverCase(priya, ctxOf(priya), caseId, { recoveredAmountMinor: 28_500n, note: "Repair booked" });
    }
  }

  // Follow-up tasks: each person creates their own (assigning to someone else needs follow_ups.assign).
  const tasks: Array<{ who: Actor; targetType: "LEAD" | "CUSTOMER" | "RECOVERY_CASE"; targetId: string; title: string; dueAt: Date; priority?: "HIGH" }> = [
    { who: rachel, targetType: "LEAD", targetId: due, title: "Call Carlos back about the ceiling leak", dueAt: ago(40), priority: "HIGH" },
    { who: priya, targetType: "LEAD", targetId: ready, title: "Confirm Thursday visit with Megan", dueAt: ago(75) },
    { who: priya, targetType: "CUSTOMER", targetId: nameOf(customers, "Megan Sullivan").id, title: "Offer Megan the yearly maintenance plan", dueAt: inMinutes(150) },
    { who: rachel, targetType: "CUSTOMER", targetId: nameOf(customers, "Isabel Torres").id, title: "Check whether the new web lead is the same household", dueAt: inMinutes(240) },
    { who: priya, targetType: "LEAD", targetId: lost, title: "Ask Brian for feedback on our quote", dueAt: inMinutes(26 * 60) },
    { who: rachel, targetType: "CUSTOMER", targetId: nameOf(customers, "Maple Street Bakery").id, title: "Review the late arrival with the bakery owner", dueAt: inMinutes(90) },
    { who: rachel, targetType: "CUSTOMER", targetId: nameOf(customers, "Lakeside Apartments LLC").id, title: "Send the building manager next month's inspection dates", dueAt: inMinutes(2 * 24 * 60) },
  ];
  if (cases[1]) tasks.push({ who: priya, targetType: "RECOVERY_CASE", targetId: String(cases[1].id), title: "Try the customer again after lunch", dueAt: inMinutes(60) });
  if (cases[0]) tasks.push({ who: rachel, targetType: "RECOVERY_CASE", targetId: String(cases[0].id), title: "Send the written quote the customer asked for", dueAt: inMinutes(3 * 60) });
  for (const task of tasks) {
    await createFollowUp(task.who, ctxOf(task.who), {
      targetType: task.targetType,
      targetId: task.targetId,
      title: task.title,
      dueAt: task.dueAt,
      priority: task.priority ?? "NORMAL",
      assigneeId: task.who.employeeId as string,
      clientEventId: randomUUID(),
    });
  }

  // The customer hub: notes, a preferred language and contact method, and a second record that looks like the same party.
  const bakery = nameOf(customers, "Maple Street Bakery").id;
  await addNote(rachel, ctxOf(rachel), bakery, { body: "Owner is Dana. Kitchen opens at 5 am: book visits after 10 am, never during the lunch rush." });
  await addNote(world.owner, ctxOf(world.owner), bakery, { body: "Technician arrived late on Nov 30; we offered a $25 goodwill credit (waiting for approval)." });
  for (const [name, locale] of [["Carlos Mendoza", "es-US"], ["Isabel Torres", "es-US"], ["Maple Street Bakery", "en-US"], ["Olga Ivanova", "he-IL"]] as const) {
    await updateCustomer(world.owner, ctxOf(world.owner), nameOf(customers, name).id, { preferredLocale: locale, preferredContactChannel: "PHONE" });
  }
  await createCustomer(world.owner, ctxOf(world.owner), {
    kind: "BUSINESS",
    name: "Maple St. Bakery",
    phone: String((await getCustomer(world.owner, bakery)).phone),
    orgUnitId: world.branchUnits.get(nameOf(customers, "Maple Street Bakery").branchKey),
    doNotContact: false,
    addresses: [],
  });

  return { leads: backdate.length, tasks: tasks.length };
}
