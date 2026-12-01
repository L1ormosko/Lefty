import { bootstrapRoleAssignment, provisionRoleTemplates } from "../../src/server/authz";
import type { Actor } from "../../src/server/core";
import { prisma, withTenant, type TenantTx } from "../../src/server/db";
import { seedFieldOperationsData } from "../seed/seed-field-operations";
import { seedFinanceData } from "../seed/seed-finance";
import { seedOperationalData } from "../seed/seed-operations";
import { DEMO_NAME, DEMO_OFFICE, DEMO_SLUG, DEMO_STATES, DEMO_TECHNICIANS, DEMO_TIME_ZONE, type DemoTrade } from "./demo-spec";

/**
 * DEMO ONLY. Creates the demo company's structure: tenant, legal entity, org tree (company > state > region > city > branch),
 * the role templates, office users and twelve technicians with logins, the seeded catalogs, and each technician's
 * qualifications, territory, job-category permissions and (all-week) availability so every planned assignment is eligible.
 * Structure rows are written directly, exactly as the development seed does; operational records go through services.
 */

const DAY_MS = 86_400_000;
const toActor = (tenantId: string, userId: string, employeeId: string | null): Actor => ({ tenantId, userId, employeeId, sessionId: "demo-seed", locale: null });

export interface DemoTechnicianRecord {
  login: string;
  name: string;
  branchKey: string;
  trade: DemoTrade;
  actor: Actor;
}

export interface DemoWorld {
  tenantId: string;
  owner: Actor;
  manager: Actor;
  dispatcher: Actor;
  leadOps: Actor;
  finance: Actor;
  finance2: Actor;
  hr: Actor;
  /** Branch key -> org unit id. */
  branchUnits: Map<string, string>;
  technicians: DemoTechnicianRecord[];
}

const QUALIFICATIONS: Record<DemoTrade, { skills: Array<[string, number]>; certifications: string[]; categories: string[] }> = {
  hvac: { skills: [["hvac-install", 4], ["hvac-repair", 4], ["smart-thermostat", 3]], certifications: ["epa-608", "tx-hvac-license", "recovery-machine"], categories: ["installation", "repair", "inspection"] },
  electrical: { skills: [["electrical-wiring", 4], ["plumbing-repair", 3], ["appliance-repair", 3]], certifications: ["tx-electrician-license", "osha-10"], categories: ["installation", "repair"] },
  general: { skills: [["hvac-repair", 3], ["plumbing-repair", 3], ["appliance-repair", 3]], certifications: ["epa-608", "osha-10"], categories: ["repair", "inspection"] },
};

async function createUnits(tx: TenantTx, tenantId: string, legalEntityId: string) {
  const root = await tx.orgUnit.create({ data: { tenantId, type: "BUSINESS_UNIT", name: "Brightline Operations", legalEntityId, timeZone: DEMO_TIME_ZONE }, select: { id: true } });
  const branchUnits = new Map<string, string>();
  for (const state of DEMO_STATES) {
    const stateUnit = await tx.orgUnit.create({ data: { tenantId, type: "STATE", name: state.name, parentId: root.id, legalEntityId }, select: { id: true } });
    const region = await tx.orgUnit.create({ data: { tenantId, type: "REGION", name: state.region, parentId: stateUnit.id, legalEntityId }, select: { id: true } });
    for (const branch of state.branches) {
      const city = await tx.orgUnit.create({ data: { tenantId, type: "CITY", name: branch.city, parentId: region.id, legalEntityId, timeZone: branch.timeZone }, select: { id: true } });
      const unit = await tx.orgUnit.create({
        data: {
          tenantId,
          type: "BRANCH",
          name: branch.name,
          parentId: city.id,
          legalEntityId,
          timeZone: branch.timeZone,
          address: { line1: "100 Main Street", city: branch.city, state: branch.state, postalCode: branch.postalCode },
        },
        select: { id: true },
      });
      branchUnits.set(branch.key, unit.id);
    }
  }
  return { rootId: root.id, branchUnits };
}

async function createPerson(
  tx: TenantTx,
  input: { tenantId: string; email: string; passwordHash: string; firstName: string; lastName: string; jobTitle: string; unitId: string; legalEntityId: string; number: string },
) {
  const since = new Date(Date.now() - 400 * DAY_MS);
  const user = await tx.user.create({ data: { tenantId: input.tenantId, email: input.email, passwordHash: input.passwordHash, status: "ACTIVE", passwordChangedAt: new Date() }, select: { id: true } });
  const employee = await tx.employee.create({
    data: {
      tenantId: input.tenantId,
      userId: user.id,
      legalEntityId: input.legalEntityId,
      employeeNumber: input.number,
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      phone: `(214) 555-01${input.number.slice(-2)}`,
      jobTitle: input.jobTitle,
      hireDate: since,
      assignments: { create: { orgUnitId: input.unitId, kind: "PRIMARY", effectiveFrom: since, reason: "Demo seed" } },
    },
    select: { id: true },
  });
  return { userId: user.id, employeeId: employee.id };
}

/** Qualifications, territory (the branch's city), job-category permissions and availability (06:00-21:00, every day). */
async function equipTechnician(tx: TenantTx, tenantId: string, employeeId: string, branchUnitId: string, trade: DemoTrade, verifierId: string, timeZone: string) {
  const plan = QUALIFICATIONS[trade];
  const branch = await tx.orgUnit.findUniqueOrThrow({ where: { id: branchUnitId }, select: { parentId: true } });
  // Effective since hiring, so the visits planned on earlier days were already covered.
  const effectiveFrom = new Date(Date.now() - 365 * DAY_MS);
  await tx.serviceTerritory.create({ data: { tenantId, employeeId, orgUnitId: branch.parentId ?? branchUnitId, includeDescendants: true, effectiveFrom } });
  for (const category of plan.categories) {
    await tx.employeeJobPermission.create({ data: { tenantId, employeeId, category, grantedById: verifierId, reason: "Demo seed", effectiveFrom } });
  }
  const verified = { status: "VERIFIED" as const, verifiedById: verifierId, verifiedAt: new Date() };
  for (const [code, level] of plan.skills) {
    const skill = await tx.skill.findFirstOrThrow({ where: { code }, select: { id: true } });
    await tx.employeeQualification.create({ data: { tenantId, employeeId, kind: "SKILL", skillId: skill.id, level, ...verified } });
  }
  for (const [certIndex, code] of plan.certifications.entries()) {
    // UI wave 2b: a few credentials come up for renewal within the warning window (still valid today), so expiry shows.
    const renewSoon = certIndex === 0 && employeeId.charCodeAt(employeeId.length - 1) % 3 === 0;
    const certification = await tx.certification.findFirstOrThrow({ where: { code }, select: { id: true, type: true, issuingAuthority: true } });
    await tx.employeeQualification.create({
      data: {
        tenantId,
        employeeId,
        kind: certification.type,
        certificationId: certification.id,
        number: certification.type === "LICENSE" ? `DEMO-${code.toUpperCase()}-${employeeId.slice(-4)}` : undefined,
        issuingAuthority: certification.issuingAuthority,
        issuedAt: new Date(new Date(Date.now() - 200 * DAY_MS).toISOString().slice(0, 10)),
        expiresAt: new Date(new Date(Date.now() + (renewSoon ? 21 : 300) * DAY_MS).toISOString().slice(0, 10)),
        ...verified,
      },
    });
  }
  for (let isoDayOfWeek = 1; isoDayOfWeek <= 7; isoDayOfWeek += 1) {
    await tx.availability.create({ data: { tenantId, employeeId, kind: "WEEKLY_WINDOW", timeZone, isoDayOfWeek, startMinute: 360, endMinute: 1260 } });
  }
}

/** Creates the demo company. Returns null when it already exists (the script is idempotent and never changes it). */
export async function createDemoWorld(passwordHash: string): Promise<DemoWorld | null> {
  if (await prisma.tenant.findUnique({ where: { slug: DEMO_SLUG }, select: { id: true } })) return null;
  const tenant = await prisma.tenant.create({ data: { slug: DEMO_SLUG, name: DEMO_NAME, defaultTimeZone: DEMO_TIME_ZONE } });
  const tenantId = tenant.id;
  const email = (login: string) => `${login}@${DEMO_SLUG}.example.test`;

  const structure = await withTenant(
    tenantId,
    async (tx) => {
      const legalEntity = await tx.legalEntity.create({ data: { tenantId, name: "Brightline", legalName: "Brightline Home Services LLC (demo)" }, select: { id: true } });
      const { rootId, branchUnits } = await createUnits(tx, tenantId, legalEntity.id);
      const roles = await provisionRoleTemplates(tx, tenantId);
      const office = new Map<string, Actor>();
      for (const [index, person] of DEMO_OFFICE.entries()) {
        const ids = await createPerson(tx, { tenantId, email: email(person.login), passwordHash, firstName: person.firstName, lastName: person.lastName, jobTitle: person.jobTitle, unitId: rootId, legalEntityId: legalEntity.id, number: `B-${String(index + 1).padStart(3, "0")}` });
        await bootstrapRoleAssignment(tx, {
          tenantId,
          userId: ids.userId,
          roleId: roles[person.templateKey],
          reason: "Demo seed",
          scopes: [person.scope === "TENANT" ? { type: "TENANT" } : { type: "ORG_UNIT", orgUnitId: rootId, includeDescendants: true }],
        });
        office.set(person.login, toActor(tenantId, ids.userId, ids.employeeId));
      }
      const technicians: Array<{ login: string; name: string; branchKey: string; trade: DemoTrade; userId: string; employeeId: string }> = [];
      for (const [index, tech] of DEMO_TECHNICIANS.entries()) {
        const unitId = branchUnits.get(tech.branch);
        if (!unitId) throw new Error(`Demo spec error: branch ${tech.branch}`);
        const ids = await createPerson(tx, { tenantId, email: email(tech.login), passwordHash, firstName: tech.firstName, lastName: tech.lastName, jobTitle: tech.trade === "hvac" ? "HVAC Technician" : tech.trade === "electrical" ? "Electrician" : "Service Technician", unitId, legalEntityId: legalEntity.id, number: `T-${String(index + 1).padStart(3, "0")}` });
        await bootstrapRoleAssignment(tx, { tenantId, userId: ids.userId, roleId: roles.TECHNICIAN, reason: "Demo seed", scopes: [{ type: "OWN" }, { type: "ASSIGNED" }] });
        technicians.push({ login: tech.login, name: `${tech.firstName} ${tech.lastName}`, branchKey: tech.branch, trade: tech.trade, ...ids });
      }
      return { branchUnits, office, technicians };
    },
    { timeout: 120_000 },
  );

  // The shared catalogs (job types, skills, certifications, lead sources, branch coordinates), lost reasons, completion forms,
  // materials and approval policies: the same functions the development seed uses.
  await seedOperationalData(tenantId, DEMO_SLUG);
  await seedFieldOperationsData(tenantId);
  await seedFinanceData(tenantId);

  const owner = structure.office.get("owner");
  if (!owner) throw new Error("Demo spec error: no owner");
  await withTenant(
    tenantId,
    async (tx) => {
      for (const tech of structure.technicians) {
        const unitId = structure.branchUnits.get(tech.branchKey) as string;
        const zone = DEMO_STATES.flatMap((state) => state.branches).find((branch) => branch.key === tech.branchKey)?.timeZone ?? DEMO_TIME_ZONE;
        await equipTechnician(tx, tenantId, tech.employeeId, unitId, tech.trade, owner.userId, zone);
      }
    },
    { timeout: 120_000 },
  );

  const officeActor = (login: string): Actor => {
    const actor = structure.office.get(login);
    if (!actor) throw new Error(`Demo spec error: ${login}`);
    return actor;
  };
  return {
    tenantId,
    owner,
    manager: officeActor("manager"),
    dispatcher: officeActor("dispatcher"),
    leadOps: officeActor("lead-ops"),
    finance: officeActor("finance"),
    finance2: officeActor("finance2"),
    hr: officeActor("hr"),
    branchUnits: structure.branchUnits,
    technicians: structure.technicians.map((tech) => ({ login: tech.login, name: tech.name, branchKey: tech.branchKey, trade: tech.trade, actor: toActor(tenantId, tech.userId, tech.employeeId) })),
  };
}
