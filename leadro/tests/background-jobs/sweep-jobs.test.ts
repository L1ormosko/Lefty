import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_SCHEDULES, enqueueJobInTx, runWorkerPass } from "@/server/background-jobs";
import { withTenant } from "@/server/db";
import "@/server/job-handlers";
import { sweepQualificationExpiry } from "@/server/qualifications";
import { buildWorld, disconnect, type World } from "../authz/fixtures";
import { jobsOfType } from "./fixtures";

let w: World;
const DAY = 86_400_000;
const dateIn = (days: number) => new Date(`${new Date(Date.now() + days * DAY).toISOString().slice(0, 10)}T00:00:00.000Z`);

beforeAll(async () => {
  w = await buildWorld("sweep-jobs");
}, 120_000);
afterAll(disconnect);

async function credential(employeeId: string, expiresInDays: number): Promise<string> {
  return withTenant(w.tenantId, async (tx) => {
    const certification = await tx.certification.create({
      data: { tenantId: w.tenantId, code: `c-${Math.random().toString(36).slice(2, 10)}`, name: "EPA 608", type: "LICENSE" },
    });
    const row = await tx.employeeQualification.create({
      data: {
        tenantId: w.tenantId, employeeId, kind: "LICENSE", certificationId: certification.id, expiresAt: dateIn(expiresInDays),
        status: "VERIFIED", verifiedById: w.hr.userId, verifiedAt: new Date(),
      },
    });
    return row.id;
  });
}

const notificationsFor = (userId: string, eventType: string) =>
  withTenant(w.tenantId, (tx) => tx.notification.findMany({ where: { tenantId: w.tenantId, recipientId: userId, eventType } }));

describe("qualifications.expiry_sweep", () => {
  it("tells the employee once about a credential expiring soon and one that just expired, not about long-expired ones", async () => {
    const employeeId = w.techA1.employeeId as string;
    const expiring = await credential(employeeId, 5);
    const expired = await credential(employeeId, -2);
    await credential(employeeId, -40);
    await credential(employeeId, 90);

    const first = await sweepQualificationExpiry(w.tenantId);
    expect(first).toEqual({ expiring: 1, expired: 1 });
    expect((await notificationsFor(w.techA1.userId, "qualification.expiring")).map((n) => n.targetId)).toEqual([expiring]);
    expect((await notificationsFor(w.techA1.userId, "qualification.expired")).map((n) => n.targetId)).toEqual([expired]);

    expect(await sweepQualificationExpiry(w.tenantId)).toEqual({ expiring: 0, expired: 0 });
  });
});

describe("the registered sweeps", () => {
  it("run as tenant jobs through the worker", async () => {
    const tenantTypes = DEFAULT_SCHEDULES.filter((schedule) => schedule.scope === "tenant").map((schedule) => schedule.jobType);
    const ids: string[] = [];
    for (const type of tenantTypes) {
      ids.push((await withTenant(w.tenantId, (tx) => enqueueJobInTx(tx, { tenantId: w.tenantId, type, idempotencyKey: `sweep-test:${type}` }))).id);
    }
    const pass = await runWorkerPass({ workerId: "sweeps", types: tenantTypes, tenantIds: [w.tenantId], skipScheduler: true });
    expect(pass.results.SUCCEEDED).toBe(tenantTypes.length);
    for (const type of tenantTypes) {
      const mine = (await jobsOfType(type)).filter((job) => job.tenantId === w.tenantId);
      expect(mine.map((job) => job.status), type).toEqual(["SUCCEEDED"]);
    }
  });
});
