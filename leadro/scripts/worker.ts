/**
 * `npm run worker`: the background worker and scheduler (Phase 7 Task 2, docs/OPERATIONS.md).
 *
 *   npm run worker                 run until SIGINT / SIGTERM
 *   npm run worker -- --once       one pass (scheduler tick, lock recovery, every due job), then exit
 *   npm run worker -- --types=a.b,c.d   only these job types
 *
 * Shutdown is graceful: the first SIGINT / SIGTERM lets the running job finish and stops; a second one exits at once (the
 * job's lock then expires and another worker retries it). Exit code 0 on a clean stop, 1 when `--once` failed.
 */
import { prisma } from "../src/server/db";
import { runWorker } from "../src/server/background-jobs";
import { logger } from "../src/server/logging";
import "../src/server/job-handlers";

function argValue(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
}

async function main(): Promise<void> {
  const once = process.argv.includes("--once");
  const types = argValue("types")?.split(",").filter(Boolean);
  const pollIntervalMs = argValue("poll-ms") ? Number(argValue("poll-ms")) : undefined;
  const controller = new AbortController();
  let signals = 0;
  const stop = (signal: string) => {
    signals += 1;
    if (signals > 1) {
      logger.warn("background worker forced to exit", { signal });
      process.exit(130);
    }
    logger.info("background worker stopping after the current job", { signal });
    controller.abort();
  };
  process.on("SIGINT", () => stop("SIGINT"));
  process.on("SIGTERM", () => stop("SIGTERM"));

  try {
    const summary = await runWorker({ once, types, pollIntervalMs, signal: controller.signal });
    if (once) process.stdout.write(`${JSON.stringify(summary)}\n`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  logger.error("background worker crashed", { error: error instanceof Error ? error.name : "unknown" });
  process.exitCode = 1;
});
