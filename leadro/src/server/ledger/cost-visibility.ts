import type { Prisma } from "@prisma/client";
import { buildScopeWhere, narrowScopeToFieldSet, resolveScope, type AccessSubject } from "@/server/authz";
import type { TenantTx } from "@/server/db";
import { ledgerEntryScopeColumns } from "./job-ref";

/**
 * Material cost entries (`MATERIAL_COST`) and the reversals of them. Their amounts ARE material costs, which Phase 4 guards with
 * the `cost` field set of `materials.*` ("reading any cost needs the cost set"); `finance_ledger.view` alone does not reveal them.
 */
const COST_ENTRY: Prisma.LedgerEntryWhereInput = {
  OR: [{ type: "MATERIAL_COST" }, { type: "REVERSAL", reverses: { is: { type: "MATERIAL_COST" } } }],
};

/**
 * Where-fragment that keeps every non-cost ledger entry and keeps cost entries (and their reversals) only where the caller's
 * `materials.view` grant reveals the `cost` set, matched on the entry's unit / legal-entity snapshot (the same attribution as
 * the ledger scope). OWN / ASSIGNED parts never match a ledger entry. Combine with the ledger scope through `withinScope`.
 *
 * Used by the report builder's `ledger_entries` dataset (Phase 6 review P6-R1); the ledger's own list API does not apply it yet
 * (P6-R3, owner ruling pending).
 */
export async function materialCostVisibilityWhere(tx: TenantTx, subject: AccessSubject, now: Date): Promise<Prisma.LedgerEntryWhereInput> {
  const costScope = narrowScopeToFieldSet(await resolveScope(tx, subject, "materials.view", now), "cost");
  if (costScope.tenantWide) return {};
  const visibleCosts = buildScopeWhere(costScope, ledgerEntryScopeColumns, now);
  return { OR: [{ NOT: COST_ENTRY }, { AND: [COST_ENTRY, visibleCosts] }] };
}
