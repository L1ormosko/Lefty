import { randomBytes } from "node:crypto";
import type { BackgroundJob } from "@prisma/client";
import { withQueueWorker } from "@/server/background-jobs/queue-context";
import { prisma, type TenantTx } from "@/server/db";
import { createTenant } from "../helpers";

/**
 * Background-job tests share the database with every other test file, so they never let a worker touch jobs they did not
 * create: each test registers handlers under a unique job type and passes `types` (and `tenantIds`) to every claim.
 */
export const uniqueType = (label: string) => `test_${label}.t${randomBytes(5).toString("hex")}`;

export async function twoTenants(label: string): Promise<{ A: string; B: string }> {
  const a = await createTenant(`${label}-a`);
  const b = await createTenant(`${label}-b`);
  return { A: a.id, B: b.id };
}

/** Reads any job, system jobs included (the queue-worker path). */
export const loadJob = (id: string): Promise<BackgroundJob> => withQueueWorker((tx) => tx.backgroundJob.findUniqueOrThrow({ where: { id } }));

export const jobsOfType = (type: string): Promise<BackgroundJob[]> =>
  withQueueWorker((tx) => tx.backgroundJob.findMany({ where: { type }, orderBy: { createdAt: "asc" } }));

/** Runs `fn` on the queue-worker path, e.g. to create a system job. */
export const asQueueWorker = <T>(fn: (tx: TenantTx) => Promise<T>): Promise<T> => withQueueWorker(fn);

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const inSeconds = (seconds: number, from: Date = new Date()) => new Date(from.getTime() + seconds * 1000);

export async function disconnect(): Promise<void> {
  await prisma.$disconnect();
}
