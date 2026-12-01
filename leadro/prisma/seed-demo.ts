import { assertPasswordMeetsPolicy, hashPassword } from "../src/server/auth";
import { PERMISSION_CATALOG, permissionKey } from "../src/server/authz";
import { prisma } from "../src/server/db";
import { registerNotificationTargets } from "../src/server/notification-targets";
import { DEMO_OFFICE, DEMO_SLUG, DEMO_TECHNICIANS } from "./demo/demo-spec";
import { createDemoCustomers, createDemoJobs, planDemoJobs } from "./demo/demo-jobs";
import { activateDemoRecoveryRule, backdateFinishedJobs, prepareDemoDispatch, createDemoLeads, recordDemoPayments, requestDemoAdjustment, startDemoShifts } from "./demo/demo-extras";
import { createDemoLeadWork } from "./demo/demo-lead-ops";
import { createDemoWorld } from "./demo/demo-world";
import { seedDemoDevelopment, seedDemoFinance, seedDemoMetrics, seedDemoTeam } from "./demo/demo-people";

/**
 * `npm run seed:demo` — DEMO DATA ONLY (UI pilot). Creates one fictional company, "Brightline Home Services (Demo)",
 * company code `brightline-demo`: two states, five branches, twelve technicians with logins, ~40 customers, ~65 jobs
 * around today in every status, leads, recovery cases, payments and an approval waiting. Times are relative to NOW, so run
 * it shortly before a demo. Refuses production; idempotent (an existing demo company is left untouched; to refresh the
 * data, recreate the database). Every seeded user signs in with SEED_PASSWORD; the owner's role requires MFA, the
 * manager (`manager@brightline-demo.example.test`), dispatcher and technicians do not.
 */
async function main(): Promise<void> {
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed demo data in production.");
  const password = process.env.SEED_PASSWORD;
  if (!password || [...password].length < 16) throw new Error("Refusing to seed: set SEED_PASSWORD (at least 16 characters).");
  assertPasswordMeetsPolicy(password);
  registerNotificationTargets(); // the recovery engine and notification resolvers, as the server registers them at start

  for (const def of PERMISSION_CATALOG) {
    await prisma.permission.upsert({
      where: { key: permissionKey(def) },
      update: {},
      create: { key: permissionKey(def), module: def.module, action: def.action, description: def.description, sensitive: def.sensitive ?? false },
    });
  }

  const world = await createDemoWorld(await hashPassword(password));
  if (!world) {
    console.log(`demo company "${DEMO_SLUG}" already exists, left unchanged`);
    return;
  }
  const now = new Date();
  await activateDemoRecoveryRule(world);
  const customers = await createDemoCustomers(world);
  const jobs = await createDemoJobs(world, customers, planDemoJobs(world, now), now);
  const shifts = await startDemoShifts(world, jobs, now);
  const payments = await recordDemoPayments(world, jobs);
  await requestDemoAdjustment(world, jobs);
  const leads = await createDemoLeads(world);
  const leadWork = await createDemoLeadWork(world, customers, now);
  await prepareDemoDispatch(world, jobs);
  await backdateFinishedJobs(world, jobs, now);
  // UI wave 2b: finance desk, HR training, published metrics and development (after the backdating: metrics read the stamps).
  await seedDemoFinance(world, jobs);
  await seedDemoTeam(world);
  await seedDemoMetrics(world);
  await seedDemoDevelopment(world);

  const counts = jobs.reduce<Record<string, number>>((acc, job) => ({ ...acc, [job.state]: (acc[job.state] ?? 0) + 1 }), {});
  console.log(`demo company "${DEMO_SLUG}" created (DEMO DATA, fictional):`);
  console.log(`  ${customers.length} customers, ${jobs.length} jobs ${JSON.stringify(counts)}, ${shifts} open shifts, ${payments} payments, ${leadWork.leads} leads (${leads} arrived today), ${leadWork.tasks} follow-ups`);
  console.log(`  sign in with company code "${DEMO_SLUG}" and SEED_PASSWORD as:`);
  for (const person of DEMO_OFFICE) console.log(`    ${person.login}@${DEMO_SLUG}.example.test  (${person.jobTitle})`);
  console.log(`    ${DEMO_TECHNICIANS[0].login}@${DEMO_SLUG}.example.test  (technician; ${DEMO_TECHNICIANS.length} in total)`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? (error.stack ?? error.message) : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
