import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { computeKpi, reportingRoleProblem, withReportingTenant } from "@/server/analytics";
import { withTenant } from "@/server/db";
import { getLedgerEntry, listLedgerEntries } from "@/server/ledger";
import { runReportQuery } from "@/server/reports";
import { disconnect } from "../authz/fixtures";
import { at, buildAnalyticsWorld, insertJob, type AnalyticsWorld } from "../analytics/fixtures";

/**
 * Regression tests of the Phase 6 whole-phase review (`docs/reviews/phase6-review.md`). Each finding was reproduced here
 * against the real test database before its fix.
 */

let w: AnalyticsWorld;
const window = { dateFrom: "2026-05-01T00:00:00Z", dateTo: "2026-06-01T00:00:00Z" };
const jobIds: string[] = [];

beforeAll(async () => {
  w = await buildAnalyticsWorld("p6-review");
  // Placements effective since January, so historical attribution (spec 3) finds them for May / June events.
  await withTenant(w.tenantId, (tx) => tx.organizationalAssignment.updateMany({ where: { tenantId: w.tenantId }, data: { effectiveFrom: at("2026-01-01T00:00:00Z") } }));
  // Six jobs in City A in May: three completed (different times), three open (completedAt null).
  for (let index = 0; index < 6; index += 1) {
    const createdAt = at(`2026-05-0${index + 1}T12:00:00Z`);
    const completed = index % 2 === 0;
    jobIds.push(
      await insertJob(w, {
        orgUnitId: w.units.cityA,
        createdAt,
        ...(completed ? { startedAt: new Date(createdAt.getTime() + 3_600_000), completedAt: new Date(createdAt.getTime() + (7 - index) * 3_600_000) } : {}),
      }),
    );
  }
});
afterAll(disconnect);

describe("checked: report pages on a nullable sort column", () => {
  it.each(["asc", "desc"] as const)("visits every row exactly once when sorting by completedAt %s", async (direction) => {
    const seen: string[] = [];
    let cursor: string | undefined;
    for (let pageNumber = 0; pageNumber < 10; pageNumber += 1) {
      const page = await runReportQuery(w.ceo.actor, {
        datasetKey: "jobs",
        columns: ["id", "completedAt"],
        filters: window,
        sort: { column: "completedAt", direction },
        limit: 2,
        ...(cursor ? { cursor } : {}),
      });
      seen.push(...page.data.map((row) => row.id as string));
      if (!page.page.nextCursor) break;
      cursor = page.page.nextCursor;
    }
    expect(seen.length).toBe(6);
    expect([...seen].sort()).toEqual([...jobIds].sort());
  });
});

describe("P6-R2 employee KPIs never describe one person", () => {
  const june = { from: "2026-06-01", to: "2026-06-30", period: "TOTAL" as const, groupBy: "CITY" as const };

  beforeAll(async () => {
    // June: City A has three jobs, all led by Tech A1 (one person), and one 8-hour shift of Tech A1.
    for (const day of ["02", "03", "04"]) {
      const createdAt = at(`2026-06-${day}T12:00:00Z`);
      await insertJob(w, {
        orgUnitId: w.units.cityA,
        createdAt,
        startedAt: new Date(createdAt.getTime() + 3_600_000),
        completedAt: new Date(createdAt.getTime() + 2 * 3_600_000),
        lead: { employeeId: w.techA1.employeeId as string, assignedAt: new Date(createdAt.getTime() + 600_000) },
      });
    }
    const startedAt = at("2026-06-02T08:00:00Z");
    const endedAt = at("2026-06-02T16:00:00Z");
    await withTenant(w.tenantId, (tx) =>
      tx.shift.create({ data: { tenantId: w.tenantId, employeeId: w.techA1.employeeId as string, orgUnitId: w.units.teamA1, status: "ENDED", startedAt, endedAt, endRecordedAt: endedAt } }),
    );
  });

  it("suppresses jobs per employee for a group of fewer than three employees", async () => {
    const result = await computeKpi(w.ceo.actor, "jobs_per_employee", june);
    const cityA = result.rows.find((row) => row.orgUnitId === w.units.cityA);
    expect(cityA).toMatchObject({ value: null, suppressed: true, recordIds: [] });
    expect(cityA).not.toHaveProperty("numerator");
    expect(cityA).not.toHaveProperty("denominator");
  });

  it("suppresses employee productivity (one person's clocked hours) for a group of fewer than three employees", async () => {
    const result = await computeKpi(w.ceo.actor, "employee_productivity", june);
    const cityA = result.rows.find((row) => row.orgUnitId === w.units.cityA);
    expect(cityA).toMatchObject({ value: null, suppressed: true, recordIds: [] });
    expect(cityA).not.toHaveProperty("denominator");
  });
});

describe("P6-R1 material costs stay behind the materials cost set in the report builder", () => {
  const entryIds: Record<string, string> = {};

  beforeAll(async () => {
    await withTenant(w.tenantId, async (tx) => {
      const jobId = jobIds[0];
      const usage = await tx.jobMaterialUsage.create({ data: { tenantId: w.tenantId, jobId, name: "Copper pipe", quantity: 2 } });
      const base = { tenantId: w.tenantId, currency: "USD", jobId, customerId: w.customerId, orgUnitId: w.units.cityA, legalEntityId: w.legalEntityId, actorUserId: w.finance.userId };
      const charge = await tx.ledgerEntry.create({ data: { ...base, type: "CHARGE", source: "JOB", amountMinor: 50_000n, idempotencyKey: `r4:charge:${jobId}`, occurredAt: at("2026-05-02T12:00:00Z") } });
      const cost = await tx.ledgerEntry.create({
        data: { ...base, type: "MATERIAL_COST", source: "MATERIAL_USAGE", materialUsageId: usage.id, amountMinor: -1_234n, idempotencyKey: `r4:cost:${usage.id}`, occurredAt: at("2026-05-02T13:00:00Z") },
      });
      const reversal = await tx.ledgerEntry.create({
        data: { ...base, type: "REVERSAL", source: "REVERSAL", reversesEntryId: cost.id, amountMinor: 1_234n, idempotencyKey: `r4:reversal:${cost.id}`, occurredAt: at("2026-05-03T13:00:00Z") },
      });
      Object.assign(entryIds, { charge: charge.id, cost: cost.id, reversal: reversal.id });
    });
  });

  const ledgerQuery = (filters: Record<string, unknown> = {}) => ({ datasetKey: "ledger_entries", columns: ["id", "type", "amountMinor", "currency"], filters: { ...window, ...filters }, limit: 100 });

  it("hides MATERIAL_COST entries and their reversals from a manager without the cost set", async () => {
    const page = await runReportQuery(w.cityManagerA.actor, ledgerQuery());
    const ids = page.data.map((row) => row.id);
    expect(ids).toContain(entryIds.charge);
    expect(ids).not.toContain(entryIds.cost);
    expect(ids).not.toContain(entryIds.reversal);
    // Filtering on the type cannot reach them either.
    const filtered = await runReportQuery(w.cityManagerA.actor, ledgerQuery({ type: ["MATERIAL_COST", "REVERSAL"] }));
    expect(filtered.data).toEqual([]);
  });

  it("shows them to a holder of the cost set (Owner)", async () => {
    const ids = (await runReportQuery(w.ceo.actor, ledgerQuery())).data.map((row) => row.id);
    expect(ids).toEqual(expect.arrayContaining([entryIds.charge, entryIds.cost, entryIds.reversal]));
  });

  it("P6-R3: the finance ledger API applies the same rule (list and single entry)", async () => {
    const managerIds = (await listLedgerEntries(w.cityManagerA.actor, { limit: 100 } as never)).data.map((row) => row.id);
    expect(managerIds).toContain(entryIds.charge);
    expect(managerIds).not.toContain(entryIds.cost);
    expect(managerIds).not.toContain(entryIds.reversal);
    await expect(getLedgerEntry(w.cityManagerA.actor, entryIds.cost)).rejects.toThrow();
    const ownerIds = (await listLedgerEntries(w.ceo.actor, { limit: 100 } as never)).data.map((row) => row.id);
    expect(ownerIds).toEqual(expect.arrayContaining([entryIds.cost, entryIds.reversal]));
    expect((await getLedgerEntry(w.ceo.actor, entryIds.cost)).id).toBe(entryIds.cost);
  });
});

describe("P6-R4 KPI org unit filter is not an existence oracle", () => {
  it("answers an unknown unit and an existing unit outside the viewer's scope the same way", async () => {
    const outside = () => computeKpi(w.cityManagerA.actor, "completed_jobs", { from: "2026-05-01", to: "2026-05-31", period: "TOTAL", groupBy: "TENANT", orgUnitId: w.units.cityB });
    const unknown = () => computeKpi(w.cityManagerA.actor, "completed_jobs", { from: "2026-05-01", to: "2026-05-31", period: "TOTAL", groupBy: "TENANT", orgUnitId: "no-such-unit" });
    await expect(unknown()).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    await expect(outside()).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    // Inside the scope (a descendant of the viewer's unit) is fine.
    const inside = await computeKpi(w.cityManagerA.actor, "completed_jobs", { from: "2026-05-01", to: "2026-05-31", period: "TOTAL", groupBy: "TENANT", orgUnitId: w.units.cityA });
    expect(inside.rows[0]).toMatchObject({ value: 3 });
    // An ancestor (State S) narrows to the covered units below it: the same figure, never more.
    const ancestor = await computeKpi(w.cityManagerA.actor, "completed_jobs", { from: "2026-05-01", to: "2026-05-31", period: "TOTAL", groupBy: "TENANT", orgUnitId: w.units.state });
    expect(ancestor.rows[0]).toMatchObject({ value: 3 });
  });
});

describe("P6-R7 recovery money KPIs leave out cases without an amount", () => {
  beforeAll(async () => {
    await withTenant(w.tenantId, async (tx) => {
      let number = 900;
      const recoveryCase = async (fields: Record<string, unknown>) => {
        number += 1;
        const outcome = await tx.jobOutcome.create({ data: { tenantId: w.tenantId, jobId: jobIds[1], visitNumber: number, outcome: "NOT_SOLD", lostReasonId: w.lostReasonId } });
        await tx.leadRecoveryCase.create({
          data: {
            tenantId: w.tenantId,
            number,
            jobOutcomeId: outcome.id,
            jobId: jobIds[1],
            customerId: w.customerId,
            orgUnitId: w.units.cityA,
            outcomeAt: at("2026-07-10T15:00:00Z"),
            presenceReason: "not_evaluated",
            ...fields,
          },
        });
      };
      await recoveryCase({ status: "RECOVERED", recoveredAt: at("2026-07-20T15:00:00Z"), recoveredAmountMinor: 5000n });
      await recoveryCase({ status: "RECOVERED", recoveredAt: at("2026-07-21T15:00:00Z") });
      await recoveryCase({ status: "CONTACTING", estimatedValueMinor: 3000n });
      await recoveryCase({ status: "CONTACTING" });
    });
  });

  const july = { from: "2026-07-01", to: "2026-07-31", period: "TOTAL" as const, groupBy: "TENANT" as const };

  it("counts only cases with a recorded or estimated amount", async () => {
    expect((await computeKpi(w.ceo.actor, "recovery_confirmed_revenue", july)).rows).toEqual([expect.objectContaining({ currency: "USD", value: 5000n, sampleCount: 1 })]);
    expect((await computeKpi(w.ceo.actor, "recovery_estimated_value", july)).rows).toEqual([expect.objectContaining({ currency: "USD", value: 3000n, sampleCount: 1 })]);
  });
});

describe("P6-R6 the reporting connection must enforce RLS", () => {
  it("refuses a superuser or BYPASSRLS role and accepts the application role", () => {
    expect(reportingRoleProblem({ rolsuper: true, rolbypassrls: false })).toMatch(/superuser/);
    expect(reportingRoleProblem({ rolsuper: false, rolbypassrls: true })).toMatch(/BYPASSRLS/);
    expect(reportingRoleProblem(undefined)).toMatch(/could not be read/);
    expect(reportingRoleProblem({ rolsuper: false, rolbypassrls: false })).toBeNull();
  });

  it("verifies the replica role on the real connection and still reads, tenant-bound, after a URL change", async () => {
    const previous = process.env.REPORTING_DATABASE_URL;
    try {
      process.env.REPORTING_DATABASE_URL = process.env.DATABASE_URL;
      expect(await withReportingTenant(w.tenantId, (tx) => tx.job.count({ where: { id: jobIds[0] } }))).toBe(1);
      // A different URL string for the same database: a new client, verified again.
      process.env.REPORTING_DATABASE_URL = `${process.env.DATABASE_URL}?application_name=leadro_reporting`;
      expect(await withReportingTenant(w.tenantId, (tx) => tx.job.count({ where: { id: jobIds[0] } }))).toBe(1);
      expect(await withReportingTenant("some-other-tenant", (tx) => tx.job.count({ where: { id: jobIds[0] } }))).toBe(0);
    } finally {
      if (previous === undefined) delete process.env.REPORTING_DATABASE_URL;
      else process.env.REPORTING_DATABASE_URL = previous;
    }
  });
});
