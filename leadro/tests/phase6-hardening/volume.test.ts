import { writeFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { KPI_CATALOG } from "@/lib/kpi-catalog";
import { computeKpi, getDashboard } from "@/server/analytics";
import { exportReport, runReportQuery } from "@/server/reports";
import { withTenant } from "@/server/db";
import { disconnect } from "../authz/fixtures";
import { contextFor } from "../org/org-helpers";
import { buildAnalyticsWorld, type AnalyticsWorld } from "../analytics/fixtures";

/**
 * Phase 6 performance check on a realistic seeded volume (spec 23.1 "performance targets must be established through testing";
 * PLAN-phase6 Task 6). Opt-in: `LEADRO_PERF=1 npx vitest run tests/phase6-hardening/volume.test.ts`. Seeds one tenant with
 * LEADRO_PERF_JOBS (default 5,000) jobs over 90 days in two cities (lead assignments, completions), as many leads, one CHARGE
 * ledger entry per job plus a reversal per 20 charges, and shifts; then times every ACTIVE KPI, four dashboards, a report page
 * and two exports as the Owner. Timings are printed and, with LEADRO_PERF_OUT, written as JSON. Nothing is asserted about speed
 * (no invented targets), only that everything computes at that volume.
 */

const JOBS = Number(process.env.LEADRO_PERF_JOBS ?? 5000);
const DAY = 86_400_000;
const enabled = process.env.LEADRO_PERF === "1";

let w: AnalyticsWorld;
const timings: Record<string, number> = {};
const start = new Date("2026-06-01T12:00:00Z");
const range = { from: "2026-06-01", to: "2026-08-29" };

async function timed<T>(label: string, fn: () => Promise<T>): Promise<T> {
  const began = performance.now();
  const result = await fn();
  timings[label] = Math.round(performance.now() - began);
  return result;
}

async function seed(): Promise<void> {
  const cities = [w.units.cityA, w.units.cityB];
  const techs = [w.techA1.employeeId as string, w.techB.employeeId as string, w.techA1Other.employeeId as string];
  for (let batch = 0; batch < JOBS; batch += 1000) {
    await withTenant(
      w.tenantId,
      async (tx) => {
        const rows = Array.from({ length: Math.min(1000, JOBS - batch) }, (_, offset) => {
          const index = batch + offset;
          const createdAt = new Date(start.getTime() + (index % 89) * DAY + (index % 13) * 3_600_000);
          const completed = index % 4 !== 0;
          return {
            id: `perfjob${String(index).padStart(7, "0")}${w.tenantId.slice(-6)}`,
            tenantId: w.tenantId,
            number: 100_000 + index,
            customerId: w.customerId,
            serviceAddressId: w.addressId,
            jobTypeId: w.jobTypeId,
            orgUnitId: cities[index % 2],
            title: `Volume job ${index}`,
            estimatedDurationMinutes: 60,
            status: completed ? ("COMPLETED" as const) : index % 8 === 0 ? ("CANCELLED" as const) : ("CREATED" as const),
            startedAt: completed ? new Date(createdAt.getTime() + 2 * 3_600_000) : null,
            completedAt: completed ? new Date(createdAt.getTime() + 4 * 3_600_000) : null,
            currentVisitNumber: index % 10 === 0 ? 2 : 1,
            quotedAmountMinor: BigInt(10_000 + index),
            currency: "USD",
            createdAt,
          };
        });
        await tx.job.createMany({ data: rows });
        await tx.jobAssignment.createMany({
          data: rows
            .filter((row) => row.completedAt !== null || row.number % 3 === 0)
            .map((row, offset) => ({
              tenantId: w.tenantId,
              jobId: row.id,
              employeeId: techs[offset % 3],
              role: "LEAD" as const,
              assignedAt: new Date(row.createdAt.getTime() + 30 * 60_000),
              method: "MANUAL" as const,
            })),
        });
        await tx.ledgerEntry.createMany({
          data: rows.map((row) => ({
            id: `perfle${row.id}`,
            tenantId: w.tenantId,
            type: "CHARGE" as const,
            source: "JOB" as const,
            amountMinor: row.quotedAmountMinor,
            currency: "USD",
            jobId: row.id,
            customerId: w.customerId,
            orgUnitId: row.orgUnitId,
            legalEntityId: w.legalEntityId,
            idempotencyKey: `perf:charge:${row.id}`,
            actorUserId: w.finance.userId,
            occurredAt: row.completedAt ?? row.createdAt,
          })),
        });
      },
      { timeout: 120_000 },
    );
  }
  await withTenant(
    w.tenantId,
    async (tx) => {
      const charges = await tx.ledgerEntry.findMany({
        where: { tenantId: w.tenantId, type: "CHARGE" },
        select: { id: true, amountMinor: true, jobId: true, orgUnitId: true, occurredAt: true },
        take: Math.floor(JOBS / 20),
      });
      await tx.ledgerEntry.createMany({
        data: charges.map((charge) => ({
          tenantId: w.tenantId,
          type: "REVERSAL" as const,
          source: "REVERSAL" as const,
          amountMinor: -charge.amountMinor,
          currency: "USD",
          jobId: charge.jobId,
          customerId: w.customerId,
          orgUnitId: charge.orgUnitId,
          legalEntityId: w.legalEntityId,
          reversesEntryId: charge.id,
          idempotencyKey: `perf:reversal:${charge.id}`,
          actorUserId: w.finance.userId,
          occurredAt: new Date(charge.occurredAt.getTime() + DAY),
        })),
      });
      await tx.lead.createMany({
        data: Array.from({ length: JOBS }, (_, index) => ({
          tenantId: w.tenantId,
          number: 100_000 + index,
          contactName: `Lead ${index}`,
          contactPhone: "+15555550100",
          orgUnitId: cities[index % 2],
          status: index % 3 === 0 ? ("CONVERTED" as const) : ("NEW" as const),
          createdAt: new Date(start.getTime() + (index % 89) * DAY),
        })),
      });
      await tx.shift.createMany({
        data: Array.from({ length: Math.floor(JOBS / 5) }, (_, index) => {
          const startedAt = new Date(start.getTime() + (index % 89) * DAY + (index % 3) * 60_000);
          return { tenantId: w.tenantId, employeeId: techs[index % 3], orgUnitId: cities[index % 2], status: "ENDED" as const, startedAt, endedAt: new Date(startedAt.getTime() + 8 * 3_600_000), endRecordedAt: new Date(startedAt.getTime() + 8 * 3_600_000) };
        }),
      });
    },
    { timeout: 120_000 },
  );
}

describe.skipIf(!enabled)("Phase 6 volume timings (opt-in)", () => {
  beforeAll(async () => {
    w = await buildAnalyticsWorld("volume");
    await timed("seed", seed);
  }, 600_000);
  afterAll(async () => {
    console.log(JSON.stringify({ jobs: JOBS, timings }, null, 2));
    if (process.env.LEADRO_PERF_OUT) writeFileSync(process.env.LEADRO_PERF_OUT, JSON.stringify({ jobs: JOBS, timings }, null, 2));
    await disconnect();
  });

  it("computes every ACTIVE KPI over 90 days, grouped by city and by month", async () => {
    for (const kpi of KPI_CATALOG.filter((entry) => entry.status === "ACTIVE")) {
      const result = await timed(`kpi.${kpi.key}`, () => computeKpi(w.ceo.actor, kpi.key, { ...range, period: "MONTH", groupBy: "CITY" }));
      expect(result.key).toBe(kpi.key);
    }
  }, 600_000);

  it("renders dashboards", async () => {
    for (const id of ["executive", "operational", "finance", "state_regional"]) {
      const view = await timed(`dashboard.${id}`, () => getDashboard(w.ceo.actor, id, range));
      expect(view.id).toBe(id);
    }
    await timed("dashboard.operational.cityManagerA", () => getDashboard(w.cityManagerA.actor, "operational", range));
  }, 600_000);

  it("pages a report and exports jobs and ledger entries", async () => {
    const ctx = contextFor(w.ceo.actor);
    const columns = ["id", "number", "title", "status", "quotedAmountMinor", "currency", "createdAt"];
    await timed("report.query.jobs.page100", () => runReportQuery(w.ceo.actor, { datasetKey: "jobs", columns, filters: {}, limit: 100 }));
    if (JOBS > 10_000) {
      // Above the synchronous cap the export is refused (and logged), never truncated.
      await expect(timed("report.export.jobs.refused", () => exportReport(w.ceo.actor, ctx, { datasetKey: "jobs", columns, filters: {}, limit: 50 }))).rejects.toMatchObject({
        code: "VALIDATION_FAILED",
      });
      return;
    }
    const jobs = await timed("report.export.jobs", () => exportReport(w.ceo.actor, ctx, { datasetKey: "jobs", columns, filters: {}, limit: 50 }));
    expect(jobs.export.rowCount).toBe(JOBS);
    const ledgerColumns = ["id", "type", "amountMinor", "currency", "jobId", "occurredAt", "memo"];
    const ledger = await timed("report.export.ledger_entries", () => exportReport(w.ceo.actor, ctx, { datasetKey: "ledger_entries", columns: ledgerColumns, filters: {}, limit: 50 }));
    expect(ledger.export.rowCount).toBeGreaterThan(JOBS);
  }, 600_000);
});
