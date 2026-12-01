import { BarList, Card, Figure, FigurePanel, Pill, Sparkline } from "@/components/ui";
import type { MessageKey, TranslateFn } from "@/lib/i18n";
import type { DashboardView, VisibleDashboardKpi } from "@/server/analytics";
import { formatCount, pluralForm } from "../../../_lib/format";
import { comparisonGroups, kpiFigure, kpiLabel, visibleByKey, type KpiFigure } from "../../_lib/kpi-display";

export interface DashboardPanelsProps {
  /** The dashboard computed over the whole range (`period: TOTAL`): the headline of every figure. */
  total: DashboardView;
  /** The same dashboard at each section's own granularity: the trends. */
  series: DashboardView;
  t: TranslateFn;
  locale: string;
  /** Org unit id -> name (units the viewer may see); others read "Not visible to you". */
  unitNames: ReadonlyMap<string, string>;
  /** Lead source id -> name. */
  sourceNames?: ReadonlyMap<string, string>;
  /** Only these sections (by key), in this order; default every section. */
  sections?: readonly string[];
  /** Headings of the sections (`h2`, or `h3` inside a page section). */
  headingLevel?: "h2" | "h3";
}

/** A quiet tag on estimated figures (the catalog marks them; spec: "estimate" where estimated). */
function EstimateTag({ t }: { t: TranslateFn }) {
  return <Pill tone="field">{t("KPI.ESTIMATE")}</Pill>;
}

function FigureCell({ figure, t, locale }: { figure: KpiFigure; t: TranslateFn; locale: string }) {
  const note =
    figure.state === "value"
      ? figure.sampleCount !== null && figure.unit !== "COUNT"
        ? t(`KPI.SAMPLE_${pluralForm(figure.sampleCount, locale)}`, { count: formatCount(figure.sampleCount, locale) })
        : figure.suppressed
          ? t("KPI.SUPPRESSED_NOTE")
          : null
      : figure.note;
  return (
    <Figure
      label={figure.label}
      value={figure.state === "value" ? figure.lines : "—"}
      tag={figure.estimate ? <EstimateTag t={t} /> : undefined}
      note={note}
      aside={figure.trend ? <Sparkline values={figure.trend} label={t("KPI.TREND_LABEL", { name: figure.label })} /> : undefined}
    />
  );
}

/** A KPI split by a fixed breakdown (lead source) as bars in its own card. */
function BreakdownCard({ figure, t, sourceNames, as }: { figure: KpiFigure; t: TranslateFn; sourceNames?: ReadonlyMap<string, string>; as: "h2" | "h3" }) {
  return (
    <Card title={figure.label} as={as} action={figure.estimate ? <EstimateTag t={t} /> : undefined}>
      {figure.breakdown && figure.breakdown.length > 0 ? (
        <BarList
          label={figure.label}
          items={figure.breakdown.slice(0, 8).map((item, index) => ({
            id: item.id ?? `none-${index}`,
            label: item.id ? (sourceNames?.get(item.id) ?? t("REPORTS.NOT_VISIBLE")) : t("REPORTS.NO_SOURCE"),
            value: item.value,
            display: item.display,
          }))}
        />
      ) : (
        <p className="text-sm text-ink-muted">{figure.note}</p>
      )}
    </Card>
  );
}

function ComparisonCard({ kpi, t, locale, unitNames, as }: { kpi: VisibleDashboardKpi; t: TranslateFn; locale: string; unitNames: ReadonlyMap<string, string>; as: "h2" | "h3" }) {
  const label = kpiLabel(kpi, t);
  const blocked = kpi.status === "BLOCKED_ON_SPEC";
  const groups = blocked || kpi.error ? [] : comparisonGroups(kpi, t, locale);
  return (
    <Card title={label} as={as} action={kpi.estimate ? <EstimateTag t={t} /> : undefined}>
      {blocked ? (
        <p className="text-sm text-ink-muted">{t(kpi.key === "compensation_expense" || kpi.key === "commission_expense" ? "KPI.AWAITING_COMPENSATION_POLICY" : "KPI.BLOCKED_NOTE")}</p>
      ) : kpi.error ? (
        <p className="text-sm text-ink-muted">{t("KPI.TOO_LARGE_NOTE")}</p>
      ) : groups.length === 0 ? (
        <p className="text-sm text-ink-muted">{t("KPI.EMPTY_NOTE")}</p>
      ) : (
        <div className="space-y-5">
          {groups.map((group) => (
            <div key={group.currency ?? "all"}>
              {groups.length > 1 && group.currency ? <p className="mb-2 text-xs font-semibold text-ink-muted">{group.currency}</p> : null}
              <BarList
                label={group.currency ? `${label} · ${group.currency}` : label}
                items={group.items.slice(0, 10).map((item, index) => ({
                  id: `${item.orgUnitId ?? "none"}-${index}`,
                  label: item.orgUnitId ? (unitNames.get(item.orgUnitId) ?? t("REPORTS.NOT_VISIBLE")) : t("REPORTS.NO_UNIT_AT_LEVEL"),
                  value: item.value,
                  display: item.display,
                }))}
              />
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

/**
 * The dashboards service's output as calm panels (spec 13.1-13.3): a section grouped at TENANT level is ONE figure panel (big
 * numbers with their trend); a comparison section is a grid of cards with one bar per unit. KPIs the viewer may not see were
 * returned as hidden and are left out without a word; blocked ones say so quietly; estimates carry the tag.
 */
export function DashboardPanels({ total, series, t, locale, unitNames, sourceNames, sections, headingLevel = "h2" }: DashboardPanelsProps) {
  const wanted = sections ? sections.map((key) => total.sections.find((section) => section.key === key)).filter((section) => section !== undefined) : total.sections;
  const Heading = headingLevel;
  const cardHeading = headingLevel === "h2" ? "h3" : "h3";
  return (
    <div className="space-y-6">
      {wanted.map((section) => {
        const totals = visibleByKey(section.kpis);
        if (totals.size === 0) return null;
        const trends = visibleByKey(series.sections.find((candidate) => candidate.key === section.key)?.kpis ?? []);
        const title = t(section.labelKey as MessageKey);
        if (section.groupBy !== "TENANT") {
          return (
            <section key={section.key} aria-label={title} className="space-y-3">
              <Heading className="text-base font-semibold text-ink">{title}</Heading>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {[...totals.values()].map((kpi) => (
                  <ComparisonCard key={kpi.key} kpi={kpi} t={t} locale={locale} unitNames={unitNames} as={cardHeading} />
                ))}
              </div>
            </section>
          );
        }
        const figures = [...totals.values()].map((kpi) => kpiFigure(kpi, trends.get(kpi.key), t, locale));
        const plain = figures.filter((figure) => figure.breakdown === null && figure.state !== "blocked");
        const breakdowns = figures.filter((figure) => figure.breakdown !== null);
        const blocked = figures.filter((figure) => figure.state === "blocked");
        return (
          <section key={section.key} aria-label={title} className="space-y-3">
            <Heading className="text-base font-semibold text-ink">{title}</Heading>
            {plain.length > 0 ? (
              <FigurePanel label={title} columns={plain.length % 3 === 0 && plain.length < 4 ? 3 : 4}>
                {plain.map((figure) => (
                  <FigureCell key={figure.key} figure={figure} t={t} locale={locale} />
                ))}
              </FigurePanel>
            ) : null}
            {breakdowns.length > 0 ? (
              <div className="grid gap-4 md:grid-cols-2">
                {breakdowns.map((figure) => (
                  <BreakdownCard key={figure.key} figure={figure} t={t} sourceNames={sourceNames} as={cardHeading} />
                ))}
              </div>
            ) : null}
            {blocked.length > 0 ? (
              <ul className="space-y-1 text-sm text-ink-muted">
                {blocked.map((figure) => (
                  <li key={figure.key}>
                    <span className="font-medium text-ink">{figure.label}</span>
                    {" · "}
                    {figure.note}
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
