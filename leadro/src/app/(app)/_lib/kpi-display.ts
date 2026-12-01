import type { KpiValueRow } from "@/lib/kpi-aggregation";
import type { KpiUnit } from "@/lib/kpi-catalog";
import { isSupportedLocale, type Locale, type MessageKey, type TranslateFn } from "@/lib/i18n";
import type { DashboardKpi, VisibleDashboardKpi } from "@/server/analytics";
import { formatCount, formatMoney } from "../../_lib/format";

/**
 * Presentation of the analytics engine's KPI rows (spec Part 13). Formatting only: every number comes from the dashboards
 * service as it computed it; nothing here adds, averages or converts values. Money stays per currency (one line per
 * currency, never a sum across them); a rate is shown from the engine's numerator and denominator.
 */

const asLocale = (locale: string): Locale => (isSupportedLocale(locale) ? locale : "en-US");

/** "1 h 20 min", "35 min", "40 s" from a duration in seconds (the engine's DURATION value is the median in seconds). */
export function formatDuration(seconds: number, t: TranslateFn, locale: string): string {
  if (seconds < 60) return t("KPI.DURATION_SECONDS", { seconds: formatCount(Math.round(seconds), locale) });
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return t("KPI.DURATION_MINUTES", { minutes: formatCount(minutes, locale) });
  const days = Math.floor(minutes / 1440);
  if (days >= 1) return t("KPI.DURATION_DAYS", { days: formatCount(days, locale), hours: formatCount(Math.round((minutes - days * 1440) / 60), locale) });
  return t("KPI.DURATION_HOURS", { hours: formatCount(Math.floor(minutes / 60), locale), minutes: formatCount(minutes % 60, locale) });
}

function formatDecimal(value: number, locale: string, digits = 1): string {
  return new Intl.NumberFormat(asLocale(locale), { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(value);
}

function formatRate(row: Pick<KpiValueRow, "numerator" | "denominator" | "value">, locale: string): string | null {
  const ratio = row.denominator ? (row.numerator ?? 0) / row.denominator : typeof row.value === "number" ? row.value : null;
  if (ratio === null) return null;
  return new Intl.NumberFormat(asLocale(locale), { style: "percent", maximumFractionDigits: 1 }).format(ratio);
}

/** One row's value as text, or null when the engine returned no value for it (a suppressed group, an empty rate). */
export function formatKpiValue(unit: KpiUnit, row: KpiValueRow, t: TranslateFn, locale: string): string | null {
  if (row.suppressed || row.value === null) return null;
  switch (unit) {
    case "COUNT":
      return formatCount(Number(row.value), locale);
    case "RATE":
      return formatRate(row, locale);
    case "DURATION":
      return formatDuration(Number(row.value), t, locale);
    case "MONEY":
      return row.currency ? formatMoney(BigInt(row.value as bigint | number | string), row.currency, locale) : null;
    case "RATIO":
    case "PER_HOUR":
      return formatDecimal(Number(row.value), locale);
  }
}

/** A number a bar or a sparkline can be drawn from (drawing only; the formatted text is always shown next to it). */
export function plotValue(unit: KpiUnit, row: KpiValueRow): number | null {
  if (row.suppressed || row.value === null) return null;
  if (unit === "RATE" && row.denominator) return (row.numerator ?? 0) / row.denominator;
  return Number(row.value);
}

export type KpiFigureState = "value" | "blocked" | "error" | "empty";

/** What one TENANT-level KPI shows: its headline line(s), a trend, and the quiet notes. */
export interface KpiFigure {
  key: string;
  label: string;
  unit: KpiUnit;
  estimate: boolean;
  state: KpiFigureState;
  /** One line per currency for money; one line otherwise. */
  lines: string[];
  /** Trend over the periods of the range (one currency only), oldest first. */
  trend: Array<number | null> | null;
  sampleCount: number | null;
  /** Rows split by a fixed breakdown (lead source): shown as bars, not as one number. */
  breakdown: Array<{ id: string | null; value: number; display: string; sampleCount: number }> | null;
  note: string | null;
  /** True when some rows were withheld because the group was too small (spec 10.3). */
  suppressed: boolean;
}

/** Labels of KPIs whose catalog entry is blocked on the compensation model: the owner-facing wording. */
const COMPENSATION_KPIS = new Set(["compensation_expense", "commission_expense"]);

export function kpiLabel(kpi: Pick<DashboardKpi, "labelKey">, t: TranslateFn): string {
  return t(kpi.labelKey as MessageKey);
}

/**
 * The headline of a KPI from the dashboard computed over the whole range (`period: TOTAL`), and its trend from the same
 * dashboard at the section's own granularity. Hidden KPIs never reach here (the caller drops them silently).
 */
export function kpiFigure(total: VisibleDashboardKpi, series: VisibleDashboardKpi | undefined, t: TranslateFn, locale: string): KpiFigure {
  const base = { key: total.key, label: kpiLabel(total, t), unit: total.unit, estimate: total.estimate, trend: null, breakdown: null, suppressed: false };
  if (total.status === "BLOCKED_ON_SPEC") {
    return { ...base, state: "blocked", lines: [], sampleCount: null, note: t(COMPENSATION_KPIS.has(total.key) ? "KPI.AWAITING_COMPENSATION_POLICY" : "KPI.BLOCKED_NOTE") };
  }
  if (total.error) return { ...base, state: "error", lines: [], sampleCount: null, note: t("KPI.TOO_LARGE_NOTE") };
  const rows = total.rows ?? [];
  const sampleCount = total.sampleCount ?? 0;
  const suppressed = rows.some((row) => row.suppressed);
  if (rows.some((row) => row.breakdownId !== undefined)) {
    const breakdown = rows
      .filter((row) => !row.suppressed && row.value !== null)
      .map((row) => ({ id: row.breakdownId ?? null, value: plotValue(total.unit, row) ?? 0, display: formatKpiValue(total.unit, row, t, locale) ?? "—", sampleCount: row.sampleCount }))
      .sort((a, b) => b.value - a.value);
    return { ...base, state: breakdown.length > 0 ? "value" : "empty", lines: [], sampleCount, breakdown, suppressed, note: breakdown.length > 0 ? null : t("KPI.EMPTY_NOTE") };
  }
  const lines = rows.map((row) => formatKpiValue(total.unit, row, t, locale)).filter((line): line is string => line !== null);
  if (lines.length === 0) {
    // A count of nothing is a true zero; any other unit has no value without records.
    if (total.unit === "COUNT" && !suppressed) return { ...base, state: "value", lines: [formatCount(0, locale)], sampleCount, note: null };
    return { ...base, state: "empty", lines: [], sampleCount, suppressed, note: t(suppressed ? "KPI.SUPPRESSED_NOTE" : "KPI.EMPTY_NOTE") };
  }
  return { ...base, state: "value", lines, sampleCount, suppressed, trend: trendOf(series), note: null };
}

/** Values per period start (oldest first) when the series is in at most one currency and has two or more periods. */
export function trendOf(series: VisibleDashboardKpi | undefined): Array<number | null> | null {
  const rows = series?.rows ?? [];
  if (!series || rows.length < 2 || rows.some((row) => row.periodStart === null || row.breakdownId !== undefined)) return null;
  if (new Set(rows.map((row) => row.currency ?? "")).size > 1) return null;
  return [...rows].sort((a, b) => (a.periodStart ?? "").localeCompare(b.periodStart ?? "")).map((row) => plotValue(series.unit, row));
}

/** Comparison rows (one per org unit, per currency for money) for a KPI grouped below TENANT level. */
export interface ComparisonGroup {
  currency: string | null;
  items: Array<{ orgUnitId: string | null; value: number; display: string; sampleCount: number }>;
}

export function comparisonGroups(kpi: VisibleDashboardKpi, t: TranslateFn, locale: string): ComparisonGroup[] {
  const byCurrency = new Map<string, ComparisonGroup>();
  for (const row of kpi.rows ?? []) {
    if (row.suppressed || row.value === null) continue;
    const display = formatKpiValue(kpi.unit, row, t, locale);
    if (display === null) continue;
    const currency = row.currency ?? null;
    const group = byCurrency.get(currency ?? "") ?? { currency, items: [] };
    group.items.push({ orgUnitId: row.orgUnitId, value: plotValue(kpi.unit, row) ?? 0, display, sampleCount: row.sampleCount });
    byCurrency.set(currency ?? "", group);
  }
  return [...byCurrency.values()].map((group) => ({ ...group, items: group.items.sort((a, b) => b.value - a.value) }));
}

/** Visible KPIs of a dashboard keyed by KPI key (hidden ones are dropped: they are omitted silently). */
export function visibleByKey(kpis: readonly DashboardKpi[]): Map<string, VisibleDashboardKpi> {
  return new Map(kpis.filter((kpi): kpi is VisibleDashboardKpi => !kpi.hidden).map((kpi) => [kpi.key, kpi]));
}

/** "Sep 1 – Nov 30, 2026" for a tenant-local date range (dates are calendar dates, formatted in UTC so they never shift). */
export function formatDateRange(from: string, to: string, locale: string): string {
  const format = new Intl.DateTimeFormat(asLocale(locale), { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  return format.formatRange(new Date(`${from}T00:00:00Z`), new Date(`${to}T00:00:00Z`));
}
