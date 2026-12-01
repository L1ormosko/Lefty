import type { ReactNode } from "react";
import { Card, Pill, Sparkline, type PillTone } from "@/components/ui";
import { isSupportedLocale, type MessageKey, type TranslateFn } from "@/lib/i18n";
import type { MetricPosition } from "@/lib/metric-position";
import { formatCount } from "../../_lib/format";

/**
 * Published performance metrics, one row per metric and breakdown, grouped by dimension (spec 10.4): never one combined
 * score. Each row says the value with what it was computed from ("7 of 9"), how many records were counted, the evidence
 * behind it and — for a manager — where it sits among comparable colleagues in WORDS. Values are the performance module's;
 * this component formats them only.
 */

export interface MetricEntry {
  id: string;
  kind: string;
  dimension: string;
  jobTypeId: string | null;
  jobCategory: string | null;
  numerator: number;
  denominator: number;
  sampleSize: number;
  enoughData: boolean;
  evidenceCount: number | null;
  periodStart: string;
  periodEnd: string;
  numeratorKind: string;
  /** Older periods first (manager view); omitted in self-service. */
  history?: Array<{ numerator: number; denominator: number; enoughData: boolean }>;
  position?: MetricPosition;
  assessment?: "STRENGTH" | "DEVELOPMENT_OPPORTUNITY" | "TYPICAL" | null;
}

const asLocale = (locale: string) => (isSupportedLocale(locale) ? locale : "en-US");

/** "78 %" for a rate, "4.6" for an average rating; null without data. */
export function metricValueText(entry: Pick<MetricEntry, "numerator" | "denominator" | "numeratorKind">, locale: string): string | null {
  if (entry.denominator <= 0) return null;
  if (entry.numeratorKind === "rating_sum") return new Intl.NumberFormat(asLocale(locale), { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(entry.numerator / entry.denominator);
  return new Intl.NumberFormat(asLocale(locale), { style: "percent", maximumFractionDigits: 0 }).format(entry.numerator / entry.denominator);
}

/** "Nov 3 – Nov 30, 2026": the value's period (its end date is exclusive, so the last day shown is the day before). */
function periodText(entry: Pick<MetricEntry, "periodStart" | "periodEnd">, locale: string): string {
  const end = new Date(Date.parse(entry.periodEnd + "T00:00:00Z") - 86_400_000);
  return new Intl.DateTimeFormat(asLocale(locale), { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).formatRange(new Date(entry.periodStart + "T00:00:00Z"), end);
}

const ASSESSMENT_TONE: Record<string, PillTone> = { STRENGTH: "done", DEVELOPMENT_OPPORTUNITY: "field", TYPICAL: "planned" };

function positionWords(position: MetricPosition, t: TranslateFn, locale: string): string {
  if (position.status === "POSITIONED") return t("PERFORMANCE.POSITION.POSITIONED", { quartile: formatCount(position.quartile ?? 0, locale), peerCount: formatCount(position.peerCount, locale) });
  return t(position.status === "NOT_ENOUGH_DATA" ? "PERFORMANCE.POSITION.NOT_ENOUGH_DATA" : "PERFORMANCE.POSITION.NOT_ENOUGH_PEERS");
}

function MetricRow({ entry, t, locale, extra }: { entry: MetricEntry; t: TranslateFn; locale: string; extra?: ReactNode }) {
  const value = entry.enoughData ? metricValueText(entry, locale) : null;
  const name = t(`PERFORMANCE.KIND.${entry.kind}` as MessageKey);
  const breakdown = entry.jobCategory ? entry.jobCategory : entry.jobTypeId ? t("PERFORMANCE.BREAKDOWN.JOB_TYPE") : null;
  const trend = entry.history && entry.history.length > 1 ? entry.history.map((period) => (period.enoughData && period.denominator > 0 ? period.numerator / period.denominator : null)) : null;
  return (
    <li className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-t border-line py-3.5 first:border-t-0">
      <div className="min-w-0">
        <p className="font-medium text-ink">
          {name}
          {breakdown ? (
            <span className="font-normal text-ink-muted">
              {" · "}
              <bdi className="capitalize">{breakdown}</bdi>
            </span>
          ) : null}
        </p>
        <p className="mt-0.5 text-xs text-ink-muted">
          {entry.enoughData
            ? t("PEOPLE.METRIC_FROM", { numerator: formatCount(entry.numerator, locale), denominator: formatCount(entry.denominator, locale) })
            : t("PERFORMANCE.NOT_ENOUGH_DATA")}
          {/* The sample is the denominator for most kinds; say it separately only when it differs. */}
          {!entry.enoughData || entry.sampleSize !== entry.denominator ? (
            <>
              {" · "}
              {t("PERFORMANCE.SAMPLE", { count: formatCount(entry.sampleSize, locale) })}
            </>
          ) : null}
          {entry.evidenceCount !== null ? (
            <>
              {" · "}
              {t("PEOPLE.EVIDENCE_COUNT", { count: formatCount(entry.evidenceCount, locale) })}
            </>
          ) : null}
        </p>
        {entry.position ? (
          <p className="mt-1 text-xs text-ink">
            {positionWords(entry.position, t, locale)}
            {entry.position.lowerIsBetter ? <span className="text-ink-muted"> · {t("PERFORMANCE.POSITION.LOWER_IS_BETTER")}</span> : null}
          </p>
        ) : null}
        {extra ? <div className="mt-2">{extra}</div> : null}
      </div>
      <div className="flex flex-col items-end gap-1.5">
        <span className="flex items-center gap-3">
          {trend ? <Sparkline values={trend} label={t("KPI.TREND_LABEL", { name })} width={64} height={22} /> : null}
          <span className="text-xl font-semibold tabular-nums text-ink">{value ?? "—"}</span>
        </span>
        {entry.assessment ? <Pill tone={ASSESSMENT_TONE[entry.assessment] ?? "idle"}>{t(`DEVELOPMENT.ASSESSMENT.${entry.assessment}` as MessageKey)}</Pill> : null}
      </div>
    </li>
  );
}

/** One card per dimension (Timeliness, Sales…), the metrics of that dimension inside. */
export function MetricGroups({ entries, t, locale, action }: { entries: MetricEntry[]; t: TranslateFn; locale: string; action?: (entry: MetricEntry) => ReactNode }) {
  const byDimension = new Map<string, MetricEntry[]>();
  for (const entry of entries) byDimension.set(entry.dimension, [...(byDimension.get(entry.dimension) ?? []), entry]);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {[...byDimension.entries()].map(([dimension, list]) => (
        <Card key={dimension} title={t(`PERFORMANCE.DIMENSION.${dimension}` as MessageKey)} description={list[0] ? periodText(list[0], locale) : undefined}>
          <ul>
            {list.map((entry) => (
              <MetricRow key={entry.id} entry={entry} t={t} locale={locale} extra={action?.(entry)} />
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}
