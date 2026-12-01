import { randomUUID } from "node:crypto";
import { nextNumber, type Actor, type RequestContext } from "@/server/core";
import { addAddress, createCustomer, listAddresses } from "@/server/customers";
import { withTenant } from "@/server/db";
import { createJob } from "@/server/jobs";
import { createLead } from "@/server/leads";

/**
 * Records the UI wave 2a specs work on (leads → contact → convert, customer search, recovery case → attempt), in the
 * e2e tenant's city. The customer, lead and job go through the services as the owner. The recovery case and its visit
 * outcome are written directly, as the service tests do (`tests/follow-ups/system-create.test.ts`): producing one through
 * the engine needs a whole field visit (shift, arrival, outcome), which the screens under test do not depend on.
 */

export interface Wave2aFixture {
  customerName: string;
  leadWork: string;
  caseNumber: number;
}

const ctxOf = (actor: Actor): RequestContext => ({ correlationId: randomUUID(), actor, sourceApp: "SYSTEM" });

async function actorOf(tenantId: string, email: string): Promise<Actor & { unitId: string }> {
  return withTenant(tenantId, async (tx) => {
    const user = await tx.user.findFirstOrThrow({ where: { email }, select: { id: true, employee: { select: { id: true, assignments: { select: { orgUnitId: true }, take: 1 } } } } });
    return { tenantId, userId: user.id, employeeId: user.employee?.id ?? null, sessionId: "e2e-seed", locale: null, unitId: user.employee?.assignments[0]?.orgUnitId ?? "" };
  });
}

export async function seedWave2a(tenantId: string, emailOf: (login: string) => string): Promise<Wave2aFixture> {
  const owner = await actorOf(tenantId, emailOf("owner"));
  const city = (await actorOf(tenantId, emailOf("city-manager"))).unitId;
  const customerName = `Gloria Fixture ${randomUUID().slice(0, 6)}`;
  const leadWork = "Thermostat replacement in the hallway";

  const customer = await createCustomer(owner, ctxOf(owner), { kind: "INDIVIDUAL", name: customerName, phone: "(214) 555-0199", orgUnitId: city, doNotContact: false, addresses: [] });
  const customerId = String(customer.id);
  await addAddress(owner, ctxOf(owner), customerId, { line1: "1200 Elm St", city: "Dallas", region: "TX", postalCode: "75201", countryCode: "US", orgUnitId: city });
  const [address] = await listAddresses(owner, customerId);
  // The e2e tenant has no operational catalogs (seedTenant only): one job type, as the service tests create it.
  const jobTypeId = await withTenant(tenantId, async (tx) => (await tx.jobType.create({ data: { tenantId, code: "e2e-thermostat", name: "Thermostat service", category: "repair", defaultDurationMinutes: 60 }, select: { id: true } })).id);

  await createLead(owner, ctxOf(owner), { priority: "NORMAL", currency: "USD", customerId, customerAddressId: address.id, jobTypeId, requestedWork: leadWork, orgUnitId: city });

  const job = await createJob(owner, ctxOf(owner), { customerId, serviceAddressId: address.id, jobTypeId, orgUnitId: city, origin: "MANUAL", title: "Furnace repair quote" });
  const caseNumber = await withTenant(tenantId, async (tx) => {
    const outcome = await tx.jobOutcome.create({ data: { tenantId, jobId: String(job.id), outcome: "CUSTOMER_UNAVAILABLE" } });
    const number = await nextNumber(tx, tenantId, "recovery_case");
    await tx.leadRecoveryCase.create({
      data: { tenantId, number, jobOutcomeId: outcome.id, jobId: String(job.id), customerId, orgUnitId: city, outcomeAt: new Date(), presenceStatus: "UNKNOWN", presenceReason: "no_location", initialValueMinor: 45_000n },
    });
    return number;
  });
  return { customerName, leadWork, caseNumber };
}
