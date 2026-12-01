import type { MessageKey, TranslateFn } from "@/lib/i18n";
import { addDays, endOfLocalDay, localIsoDate, startOfLocalDay } from "@/lib/zoned-time";
import type { DatasetColumnView, DatasetView, SavedViewView } from "@/server/reports";
import { formatDateTimeShort, formatMoney } from "../../../_lib/format";

/**
 * The report builder's state lives in the URL (dataset, columns, filters, saved view, page), so a report is a link that can
 * be bookmarked and reloaded. This file turns that state into the reports service's definition and formats the cells it
 * returns. It adds no rule: which datasets, columns and rows the viewer gets is the service's decision.
 */

export type SearchParams = Record<string, string | string[] | undefined>;

export interface BuilderState {
  datasetKey: string | null;
  columns: string[];
  /** Tenant-local dates of the dataset's date column (both included). */
  from: string | null;
  to: string | null;
  /** Column key -> one chosen value (`in` filters) or "true" / "false" (boolean filters). */
  filters: Record<string, string>;
  viewId: string | null;
  cursor: string | null;
}

const first = (value: string | string[] | undefined): string | undefined => (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
const all = (value: string | string[] | undefined): string[] => (Array.isArray(value) ? value : value ? [value] : []).map((entry) => entry.trim()).filter(Boolean);
const isDate = (value: string | undefined): value is string => value !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(value);

export function readBuilderState(params: SearchParams): BuilderState {
  const filters: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    if (!key.startsWith("f_")) continue;
    const chosen = first(value);
    if (chosen) filters[key.slice(2)] = chosen;
  }
  const from = first(params.from);
  const to = first(params.to);
  return {
    datasetKey: first(params.dataset) ?? null,
    columns: all(params.col),
    from: isDate(from) ? from : null,
    to: isDate(to) ? to : null,
    filters,
    viewId: first(params.view) ?? null,
    cursor: first(params.cursor) ?? null,
  };
}

/** Columns shown first when a dataset is picked: the readable ones, ids last. */
export function defaultColumns(dataset: DatasetView): string[] {
  const readable = dataset.columns.filter((column) => column.type !== "id").map((column) => column.key);
  return readable.slice(0, 7);
}

/** A money column is unreadable without its currency: the currency column is always carried along. */
export function withCurrencyColumns(dataset: DatasetView, columns: string[]): string[] {
  const known = new Set(dataset.columns.map((column) => column.key));
  const result = columns.filter((key) => known.has(key));
  for (const key of [...result]) {
    const currency = dataset.columns.find((column) => column.key === key)?.currencyColumn;
    if (currency && known.has(currency) && !result.includes(currency)) result.push(currency);
  }
  return result;
}

/** The service filters of the URL state: the date range in the tenant's zone (half-open) and the per-column choices. */
export function toServiceFilters(dataset: DatasetView, state: BuilderState, timeZone: string): Record<string, unknown> {
  const filters: Record<string, unknown> = {};
  if (state.from) filters.dateFrom = new Date(startOfLocalDay(state.from, timeZone)).toISOString();
  if (state.to) filters.dateTo = new Date(endOfLocalDay(state.to, timeZone)).toISOString();
  for (const column of dataset.columns) {
    const chosen = state.filters[column.key];
    if (!chosen || !column.filter) continue;
    if (column.filter === "boolean") {
      if (chosen === "true" || chosen === "false") filters[column.key] = chosen === "true";
    } else if (!column.enumValues || column.enumValues.includes(chosen)) {
      filters[column.key] = [chosen];
    }
  }
  return filters;
}

/** The URL state of a saved view, so its definition shows in the form (dates back in the tenant's zone). */
export function stateOfView(view: SavedViewView, timeZone: string): BuilderState {
  const stored = (view.filters ?? {}) as Record<string, unknown>;
  const filters: Record<string, string> = {};
  for (const [key, value] of Object.entries(stored)) {
    if (key === "dateFrom" || key === "dateTo") continue;
    if (Array.isArray(value) && typeof value[0] === "string") filters[key] = value[0];
    else if (typeof value === "boolean") filters[key] = String(value);
  }
  const dateOf = (value: unknown, exclusive: boolean) => {
    if (typeof value !== "string") return null;
    const local = localIsoDate(Date.parse(value), timeZone);
    return exclusive ? addDays(local, -1) : local;
  };
  return { datasetKey: view.datasetKey, columns: view.columns, from: dateOf(stored.dateFrom, false), to: dateOf(stored.dateTo, true), filters, viewId: view.id, cursor: null };
}

/** `/reports?tab=builder&...` for a state (and an optional page cursor). */
export function builderHref(state: Partial<BuilderState>): string {
  const params = new URLSearchParams({ tab: "builder" });
  if (state.viewId) params.set("view", state.viewId);
  if (state.datasetKey) params.set("dataset", state.datasetKey);
  for (const column of state.columns ?? []) params.append("col", column);
  if (state.from) params.set("from", state.from);
  if (state.to) params.set("to", state.to);
  for (const [key, value] of Object.entries(state.filters ?? {})) params.set(`f_${key}`, value);
  if (state.cursor) params.set("cursor", state.cursor);
  return `/reports?${params.toString()}`;
}

const UPPER_SNAKE = (key: string) => key.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toUpperCase();

export const datasetLabel = (key: string, t: TranslateFn): string => t(`REPORT.DATASET.${key.toUpperCase()}` as MessageKey);
export const columnLabel = (key: string, t: TranslateFn): string => t(`REPORT.COLUMN.${UPPER_SNAKE(key)}` as MessageKey);

/** Catalog prefix of an enum column's values (dataset + column), reusing the wording of the screens that own them. */
const ENUM_PREFIXES: Record<string, string> = {
  "jobs.status": "JOB.STATUS",
  "jobs.origin": "JOB.ORIGIN",
  "payments.method": "OUTCOME.PAYMENT_METHOD",
  "payments.status": "FINANCE.PAYMENT.STATUS",
  "payments.origin": "FINANCE.PAYMENT.ORIGIN",
  "ledger_entries.type": "FINANCE.LEDGER.TYPE",
  "ledger_entries.source": "FINANCE.LEDGER.SOURCE",
  "leads.status": "REPORT.VALUE.LEAD_STATUS",
  "customers.kind": "REPORT.VALUE.CUSTOMER_KIND",
  "recovery_cases.status": "RECOVERY.STATUS",
  "job_outcomes.outcome": "OUTCOME.TYPE",
  "job_outcomes.paymentMethod": "OUTCOME.PAYMENT_METHOD",
  "job_outcomes.paymentStatus": "OUTCOME.PAYMENT_STATUS",
  "follow_up_tasks.targetType": "FOLLOW_UP.TARGET",
  "follow_up_tasks.status": "FOLLOW_UP.STATUS",
  "follow_up_tasks.origin": "FOLLOW_UP.ORIGIN",
  "training_records.status": "TRAINING.RECORD_STATUS",
};

/** "PENDING_ASSIGNMENT" -> "Pending assignment" (last resort when no catalog wording exists). */
const humanize = (value: string) => value.charAt(0) + value.slice(1).toLowerCase().replace(/_/g, " ");

export function enumLabel(datasetKey: string, columnKey: string, value: string, t: TranslateFn): string {
  const prefix = columnKey === "priority" ? "JOB.PRIORITY" : ENUM_PREFIXES[`${datasetKey}.${columnKey}`];
  if (prefix) {
    const key = `${prefix}.${value}`;
    const text = t(key as MessageKey);
    if (text !== key) return text;
  }
  return humanize(value);
}

export interface CellContext {
  datasetKey: string;
  t: TranslateFn;
  locale: string;
  timeZone: string;
}

/** One cell as text. Money is shown in its own row's currency (never converted, never summed). */
export function formatCell(column: DatasetColumnView, row: Record<string, unknown>, context: CellContext): string {
  const value = row[column.key];
  if (value === null || value === undefined || value === "") return "—";
  switch (column.type) {
    case "money": {
      const currency = column.currencyColumn ? row[column.currencyColumn] : null;
      return typeof currency === "string" ? formatMoney(value as bigint, currency, context.locale) : String(value);
    }
    case "instant":
      return formatDateTimeShort(value as Date | string, context.locale, context.timeZone);
    case "date":
      return new Intl.DateTimeFormat(context.locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${String(value).slice(0, 10)}T00:00:00Z`));
    case "boolean":
      return context.t(value ? "COMMON.YES" : "COMMON.NO");
    case "enum":
      return enumLabel(context.datasetKey, column.key, String(value), context.t);
    case "integer":
      return new Intl.NumberFormat(context.locale).format(Number(value));
    case "id":
      // A record reference, shortened: the full id stays in the CSV export.
      return `…${String(value).slice(-6)}`;
    default:
      return String(value);
  }
}
