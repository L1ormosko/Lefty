import { randomUUID } from "node:crypto";
import { getDashboard, type DashboardQuery, type DashboardView } from "@/server/analytics";
import type { Actor } from "@/server/core";
import { listLeadSources } from "@/server/leads";
import { loadActiveUnits } from "../admin/_lib/options";

/**
 * Reads one dashboard twice through the dashboards service: over the whole range (`period: TOTAL`, the figure the panel
 * shows) and at each section's own granularity (the trend). Both calls run with the viewer's actor, so hidden KPIs and the
 * viewer's scope are the service's; nothing is recomputed here.
 */
export async function loadDashboardPair(actor: Actor, id: string, query: Omit<DashboardQuery, "period">): Promise<{ total: DashboardView; series: DashboardView }> {
  const ctx = { correlationId: randomUUID(), sourceApp: "WEB" as const };
  const total = await getDashboard(actor, id, { ...query, period: "TOTAL" }, ctx);
  const series = await getDashboard(actor, id, query, ctx);
  return { total, series };
}

/** Names of the org units the viewer may see (comparison bars); units outside it stay unnamed. */
export async function loadUnitNames(actor: Actor): Promise<Map<string, string>> {
  const units = await loadActiveUnits(actor, { active: "all" });
  return new Map(units.map((unit) => [unit.id, unit.name]));
}

/** Lead source names for the "by source" bars; empty when the viewer may not read the lead catalog. */
export async function loadSourceNames(actor: Actor): Promise<Map<string, string>> {
  try {
    const sources = await listLeadSources(actor);
    return new Map(sources.map((source) => [String(source.id), String(source.name ?? "")]));
  } catch {
    return new Map();
  }
}
