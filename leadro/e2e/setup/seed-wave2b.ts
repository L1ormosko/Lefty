import { randomUUID } from "node:crypto";
import { encryptSecret } from "@/server/auth/secret-box";
import { bootstrapRoleAssignment } from "@/server/authz";
import type { Actor, RequestContext } from "@/server/core";
import { addAddress, createCustomer, listAddresses } from "@/server/customers";
import { withTenant } from "@/server/db";
import { createJob } from "@/server/jobs";
import { createCourse } from "@/server/training";
import { base32Encode, generateTotpSecret } from "@/lib/totp";
import { seedFinanceData } from "../../prisma/seed/seed-finance";
import { seedOperationalData } from "../../prisma/seed/seed-operations";

/**
 * UI wave 2b happy paths (finance, team, reports) need more than the role-template users: the operational catalogs and the
 * default approval policies, one job to adjust, a second Finance Director (so one approves what the other asked: separation
 * of duties), MFA secrets for the Finance and HR users (their roles require MFA) and one course in the training catalog.
 * Operational records go through the services, as the demo seed does.
 */
export interface Wave2bFixture {
  jobNumber: string;
  technicianEmployeeId: string;
  courseName: string;
  finance: { email: string; totpSecretBase32: string };
  finance2: { email: string; totpSecretBase32: string };
  hr: { email: string; totpSecretBase32: string };
}

const ctxOf = (actor: Actor): RequestContext => ({ correlationId: randomUUID(), actor, sourceApp: "SYSTEM" });

export async function seedWave2b(tenantId: string, slug: string, passwordHash: string): Promise<Wave2bFixture> {
  await seedOperationalData(tenantId, slug);
  await seedFinanceData(tenantId);
  const emailOf = (login: string) => `${login}@${slug}.example.test`;

  const secrets = { finance: generateTotpSecret(), finance2: generateTotpSecret(), hr: generateTotpSecret() };
  const people = await withTenant(tenantId, async (tx) => {
    const find = (login: string) => tx.user.findFirstOrThrow({ where: { tenantId, email: emailOf(login) }, select: { id: true, employee: { select: { id: true } } } });
    const owner = await find("owner");
    const hr = await find("hr");
    const finance = await find("finance");
    const technician = await find("technician");
    const financeEmployee = await tx.employee.findFirstOrThrow({ where: { tenantId, userId: finance.id }, select: { legalEntityId: true } });
    // The second Finance Director: same template, tenant scope.
    const user = await tx.user.create({ data: { tenantId, email: emailOf("finance2"), passwordHash, status: "ACTIVE", passwordChangedAt: new Date() }, select: { id: true } });
    await tx.employee.create({ data: { tenantId, userId: user.id, legalEntityId: financeEmployee.legalEntityId, employeeNumber: "E-9002", firstName: "Second", lastName: "Controller", email: emailOf("finance2"), jobTitle: "Finance Controller", hireDate: new Date() } });
    const role = await tx.role.findFirstOrThrow({ where: { tenantId, templateKey: "FINANCE_DIRECTOR" }, select: { id: true } });
    await bootstrapRoleAssignment(tx, { tenantId, userId: user.id, roleId: role.id, reason: "E2E seed", scopes: [{ type: "TENANT" }] });
    for (const [login, secret] of Object.entries(secrets)) {
      await tx.user.update({ where: { tenantId_email: { tenantId, email: emailOf(login) } }, data: { mfaEnabled: true, mfaSecretEncrypted: encryptSecret(secret) } });
    }
    return { owner, hr, technicianEmployeeId: technician.employee?.id as string };
  });

  const owner: Actor = { tenantId, userId: people.owner.id, employeeId: people.owner.employee?.id ?? null, sessionId: "e2e-seed", locale: null };
  const hr: Actor = { tenantId, userId: people.hr.id, employeeId: people.hr.employee?.id ?? null, sessionId: "e2e-seed", locale: null };
  const { unitId, jobTypeId } = await withTenant(tenantId, async (tx) => ({
    unitId: (await tx.orgUnit.findFirstOrThrow({ where: { tenantId, type: "CITY" }, select: { id: true } })).id,
    jobTypeId: (await tx.jobType.findFirstOrThrow({ where: { tenantId }, select: { id: true }, orderBy: { code: "asc" } })).id,
  }));
  const customer = await createCustomer(owner, ctxOf(owner), { kind: "INDIVIDUAL", name: "E2E Finance Customer", orgUnitId: unitId, doNotContact: false, addresses: [] });
  await addAddress(owner, ctxOf(owner), String(customer.id), { label: "Home", line1: "1 Test Street", city: "Austin", region: "TX", postalCode: "78701", countryCode: "US", orgUnitId: unitId });
  const [address] = await listAddresses(owner, String(customer.id));
  const job = await createJob(owner, ctxOf(owner), { customerId: String(customer.id), serviceAddressId: address.id, jobTypeId, origin: "MANUAL", title: "E2E adjustment job", quotedAmountMinor: 20_000n, currency: "USD" });
  const courseName = "E2E ladder safety";
  await createCourse(hr, ctxOf(hr), { code: "e2e-ladder-safety", name: courseName, category: "Safety", validityDays: 365 });

  return {
    jobNumber: String(job.number),
    technicianEmployeeId: people.technicianEmployeeId,
    courseName,
    finance: { email: emailOf("finance"), totpSecretBase32: base32Encode(secrets.finance) },
    finance2: { email: emailOf("finance2"), totpSecretBase32: base32Encode(secrets.finance2) },
    hr: { email: emailOf("hr"), totpSecretBase32: base32Encode(secrets.hr) },
  };
}
