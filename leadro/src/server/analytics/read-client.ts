import { PrismaClient } from "@prisma/client";
import { withTenant, type TenantTx } from "@/server/db";

/**
 * The analytics read path (spec 2: "heavy reporting can later be separated from the main transactional workload").
 *
 * With `REPORTING_DATABASE_URL` set, KPI data is read from that database (a read replica); without it, from the primary. Either
 * way the read runs in a READ ONLY transaction whose `app.tenant_id` is bound like `withTenant`, so row-level security filters
 * every row exactly as on the primary and analytics can never write a business table. Permission and scope checks do NOT use
 * this client: they read the primary, so a revoked grant takes effect immediately even while a replica lags.
 *
 * The replica must connect as the same non-superuser, NOBYPASSRLS role: otherwise RLS silently stops filtering. That is checked
 * (review P6-R6): the first transaction of each reporting client reads the role's attributes and refuses to return any data when
 * the role is a superuser or may bypass RLS.
 */

interface ReportingClient {
  url: string;
  client: PrismaClient;
  /** Set once the connection role was verified to enforce RLS. */
  roleVerified: boolean;
}

const globalForReporting = globalThis as unknown as { leadroReportingClient?: ReportingClient };

/** One client per configured URL; a changed URL (e.g. in tests or after a config reload) gets a new, re-verified client. */
function reportingClient(url: string): ReportingClient {
  const cached = globalForReporting.leadroReportingClient;
  if (cached && cached.url === url) return cached;
  if (cached) void cached.client.$disconnect();
  const created: ReportingClient = { url, client: new PrismaClient({ datasourceUrl: url, log: ["error"] }), roleVerified: false };
  globalForReporting.leadroReportingClient = created;
  return created;
}

/** Why a connection role must not serve tenant reads, or null when it enforces RLS. Pure, for tests. */
export function reportingRoleProblem(role: { rolsuper: boolean; rolbypassrls: boolean } | undefined): string | null {
  if (!role) return "the reporting connection's role could not be read";
  if (role.rolsuper) return "the reporting connection's role is a superuser (row-level security would not apply)";
  if (role.rolbypassrls) return "the reporting connection's role has BYPASSRLS (row-level security would not apply)";
  return null;
}

const READ_TIMEOUTS = { maxWait: 5_000, timeout: 30_000 };

/** Runs `fn` in a read-only, tenant-bound transaction on the reporting database (or the primary when none is configured). */
export async function withReportingTenant<T>(tenantId: string, fn: (tx: TenantTx) => Promise<T>): Promise<T> {
  const url = process.env.REPORTING_DATABASE_URL?.trim();
  if (!url) {
    return withTenant(
      tenantId,
      async (tx) => {
        await tx.$executeRaw`SET TRANSACTION READ ONLY`;
        return fn(tx);
      },
      READ_TIMEOUTS,
    );
  }
  if (tenantId.trim() === "") throw new Error("withReportingTenant requires a non-empty tenantId");
  const reporting = reportingClient(url);
  return reporting.client.$transaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    if (!reporting.roleVerified) {
      // Tenant isolation depends on RLS; a misconfigured replica user must fail closed, never read across tenants.
      const [role] = await tx.$queryRaw<Array<{ rolsuper: boolean; rolbypassrls: boolean }>>`SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`;
      const problem = reportingRoleProblem(role);
      if (problem) throw new Error(`Refusing to read analytics data: ${problem}. Set REPORTING_DATABASE_URL to the NOBYPASSRLS application role.`);
      reporting.roleVerified = true;
    }
    // Same tenant binding as withTenant (is_local = true: it cannot leak to another request on the pooled connection).
    await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
    return fn(tx);
  }, READ_TIMEOUTS);
}
