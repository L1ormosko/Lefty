import { Card, Checkbox, DatePicker, EmptyState, Select, TextInput, buttonClass, cx, focusRing } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import type { Actor } from "@/server/core";
import { getView, listDatasets, listViews, runReportQuery, type DatasetView, type ReportPage } from "@/server/reports";
import { ActionDialog } from "../../admin/_components/ActionDialog";
import { AdminField } from "../../admin/_components/AdminField";
import { AccessDenied } from "../../admin/_components/AdminPage";
import { forbiddenAsNull } from "../../admin/_lib/options";
import { loadForPage } from "../../admin/_lib/page-guard";
import { exportReportAction, saveReportViewAction } from "../actions";
import { builderHref, columnLabel, datasetLabel, defaultColumns, enumLabel, formatCell, readBuilderState, stateOfView, toServiceFilters, withCurrencyColumns, type BuilderState, type SearchParams } from "../_lib/report-builder";
import { ExportButton } from "./ExportButton";

/** Rows per page of the results table. */
const PAGE_SIZE = 50;

/** The definition as hidden inputs (save view, export): dataset, columns and the service filters as JSON. */
function DefinitionInputs({ datasetKey, columns, filters, viewId }: { datasetKey: string; columns: string[]; filters: Record<string, unknown>; viewId?: string | null }) {
  return (
    <>
      {viewId ? <input type="hidden" name="viewId" value={viewId} /> : null}
      <input type="hidden" name="datasetKey" value={datasetKey} />
      {columns.map((column) => (
        <input key={column} type="hidden" name="col" value={column} />
      ))}
      <input type="hidden" name="filters" value={JSON.stringify(filters)} />
    </>
  );
}

function ResultsTable({ dataset, page, t, locale, timeZone }: { dataset: DatasetView; page: ReportPage; t: TranslateFn; locale: string; timeZone: string }) {
  const columns = page.meta.columns.map((key) => dataset.columns.find((column) => column.key === key)).filter((column) => column !== undefined);
  const header = "whitespace-nowrap px-4 pb-2 pt-3 text-start text-xs font-medium text-ink-muted";
  if (page.data.length === 0) return <EmptyState title={t("REPORTS.NO_ROWS_TITLE")} description={t("REPORTS.NO_ROWS_DESCRIPTION")} />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{datasetLabel(dataset.key, t)}</caption>
        <thead className="border-b border-line">
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col" className={cx(header, column.type === "money" || column.type === "integer" ? "text-end" : undefined)}>
                {columnLabel(column.key, t)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {page.data.map((row, index) => (
            <tr key={String(row.id ?? index)} className="border-t border-line/70 first:border-t-0 hover:bg-surface-subtle">
              {columns.map((column) => (
                <td key={column.key} className={cx("whitespace-nowrap px-4 py-2", column.type === "money" || column.type === "integer" ? "text-end tabular-nums" : undefined, column.type === "id" ? "font-mono text-xs text-ink-muted" : undefined)}>
                  {column.type === "text" ? <bdi>{formatCell(column, row, { datasetKey: dataset.key, t, locale, timeZone })}</bdi> : formatCell(column, row, { datasetKey: dataset.key, t, locale, timeZone })}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {page.meta.hiddenColumns.length > 0 ? <p className="border-t border-line px-4 py-2 text-xs text-ink-muted">{t("REPORTS.HIDDEN_COLUMNS_NOTE")}</p> : null}
    </div>
  );
}

/**
 * The report builder (spec 13.5): pick a dataset the viewer may read (`listDatasets`), the columns and filters, see the rows
 * (`runReportQuery`, paged), save the definition as a view (`createView`) and export it as CSV (`exportReport`). Everything is
 * in the URL; the dataset, the visible columns, the row scope and the export permission are the service's decisions.
 */
export async function BuilderTab({ actor, t, locale, timeZone, params }: { actor: Actor; t: TranslateFn; locale: string; timeZone: string; params: SearchParams }) {
  const loaded = await loadForPage(async () => ({ datasets: await listDatasets(actor), views: await forbiddenAsNull(listViews(actor, { limit: 50, includeArchived: "false" })) }));
  if (loaded.denied) return <AccessDenied t={t} />;
  const { datasets, views } = loaded.data;
  if (datasets.length === 0) {
    return (
      <div className="rounded-panel border border-line bg-surface">
        <EmptyState title={t("REPORTS.NO_DATASETS_TITLE")} description={t("REPORTS.NO_DATASETS_DESCRIPTION")} />
      </div>
    );
  }

  let state: BuilderState = readBuilderState(params);
  let viewName: string | null = null;
  if (state.viewId) {
    const view = await loadForPage(() => getView(actor, state.viewId as string));
    if (view.denied) return <AccessDenied t={t} />;
    state = { ...stateOfView(view.data, timeZone), cursor: state.cursor };
    viewName = view.data.name;
  }
  const dataset = datasets.find((entry) => entry.key === state.datasetKey) ?? null;
  const columns = dataset ? withCurrencyColumns(dataset, state.columns.length > 0 ? state.columns : defaultColumns(dataset)) : [];
  const filters = dataset ? toServiceFilters(dataset, state, timeZone) : {};
  const ran = dataset && columns.length > 0 ? await loadForPage(() => runReportQuery(actor, state.viewId ? { viewId: state.viewId, cursor: state.cursor ?? undefined, limit: PAGE_SIZE } : { datasetKey: dataset.key, columns, filters, cursor: state.cursor ?? undefined, limit: PAGE_SIZE })) : null;
  if (ran?.denied) return <AccessDenied t={t} />;
  const page = ran?.data ?? null;
  const filterable = dataset?.columns.filter((column) => column.filter === "boolean" || (column.filter === "in" && column.enumValues)) ?? [];
  const dialog = { cancelLabel: t("COMMON.CANCEL"), closeLabel: t("COMMON.CLOSE") };

  return (
    <div className="grid gap-5 lg:grid-cols-[22rem_1fr]">
      <div className="space-y-5">
        <Card title={t("REPORTS.BUILD_TITLE")} description={t("REPORTS.BUILD_DESCRIPTION")}>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("REPORTS.STEP_DATASET")}</p>
          <nav aria-label={t("REPORTS.STEP_DATASET")} className="flex flex-wrap gap-2">
            {datasets.map((entry) => (
              <a
                key={entry.key}
                href={builderHref({ datasetKey: entry.key })}
                aria-current={entry.key === dataset?.key ? "page" : undefined}
                className={cx("inline-flex h-8 items-center rounded-full border px-3 text-sm", focusRing, entry.key === dataset?.key ? "border-deep bg-deep font-semibold text-white" : "border-line text-ink hover:border-line-strong")}
              >
                {datasetLabel(entry.key, t)}
              </a>
            ))}
          </nav>

          {dataset ? (
            <form action="/reports" method="get" className="mt-5 space-y-5">
              <input type="hidden" name="tab" value="builder" />
              <input type="hidden" name="dataset" value={dataset.key} />
              <fieldset>
                <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("REPORTS.STEP_COLUMNS")}</legend>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                  {dataset.columns.map((column) => (
                    <Checkbox key={column.key} id={`col-${column.key}`} name="col" value={column.key} label={columnLabel(column.key, t)} defaultChecked={columns.includes(column.key)} />
                  ))}
                </div>
              </fieldset>
              <fieldset className="space-y-3">
                <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("REPORTS.STEP_FILTERS")}</legend>
                <div className="grid grid-cols-2 gap-2">
                  <AdminField label={t("REPORTS.DATE_FROM", { column: columnLabel(dataset.dateColumn, t) })} htmlFor="filter-from">
                    <DatePicker id="filter-from" name="from" defaultValue={state.from ?? undefined} />
                  </AdminField>
                  <AdminField label={t("REPORTS.TO")} htmlFor="filter-to">
                    <DatePicker id="filter-to" name="to" defaultValue={state.to ?? undefined} />
                  </AdminField>
                </div>
                {filterable.map((column) => (
                  <AdminField key={column.key} label={columnLabel(column.key, t)} htmlFor={`filter-${column.key}`}>
                    <Select
                      id={`filter-${column.key}`}
                      name={`f_${column.key}`}
                      defaultValue={state.filters[column.key] ?? ""}
                      placeholder={t("REPORTS.ANY_VALUE")}
                      options={
                        column.filter === "boolean"
                          ? [
                              { value: "true", label: t("COMMON.YES") },
                              { value: "false", label: t("COMMON.NO") },
                            ]
                          : (column.enumValues ?? []).map((value) => ({ value, label: enumLabel(dataset.key, column.key, value, t) }))
                      }
                    />
                  </AdminField>
                ))}
              </fieldset>
              <button type="submit" className={cx(buttonClass("primary"), "w-full")}>{t("REPORTS.SHOW_RESULTS")}</button>
            </form>
          ) : (
            <p className="mt-4 text-sm text-ink-muted">{t("REPORTS.PICK_DATASET")}</p>
          )}
        </Card>

        <Card title={t("REPORTS.SAVED_VIEWS")}>
          {views && views.data.length > 0 ? (
            <ul className="space-y-1">
              {views.data.map((view) => (
                <li key={view.id}>
                  <a href={builderHref({ viewId: view.id })} aria-current={view.id === state.viewId ? "page" : undefined} className={cx("-mx-2 flex items-baseline justify-between gap-3 rounded-lg px-2 py-2 text-sm hover:bg-surface-subtle", focusRing, view.id === state.viewId ? "bg-teal-50" : undefined)}>
                    <span dir="auto" className="min-w-0 truncate font-medium text-ink">{view.name}</span>
                    <span className="shrink-0 text-xs text-ink-muted">{datasetLabel(view.datasetKey, t)}</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-muted">{t("REPORTS.NO_SAVED_VIEWS")}</p>
          )}
        </Card>
      </div>

      <Card
        title={viewName ?? (dataset ? datasetLabel(dataset.key, t) : t("REPORTS.RESULTS"))}
        description={dataset ? t("REPORTS.RESULTS_DESCRIPTION") : undefined}
        flush
        action={
          dataset && page ? (
            <div className="flex flex-wrap items-center gap-2">
              {!state.viewId ? (
                <ActionDialog {...dialog} triggerLabel={t("REPORTS.SAVE_VIEW")} title={t("REPORTS.SAVE_VIEW")} description={t("REPORTS.SAVE_VIEW_HINT")} submitLabel={t("COMMON.SAVE")} action={saveReportViewAction}>
                  <DefinitionInputs datasetKey={dataset.key} columns={columns} filters={filters} />
                  <AdminField label={t("REPORTS.VIEW_NAME")} htmlFor="view-name" required>
                    <TextInput id="view-name" name="name" required maxLength={120} />
                  </AdminField>
                </ActionDialog>
              ) : null}
              {dataset.exportable ? (
                <ExportButton label={t("REPORTS.EXPORT_CSV")} busyLabel={t("REPORTS.EXPORTING")} doneLabel={t("REPORTS.EXPORTED")} action={exportReportAction}>
                  <DefinitionInputs datasetKey={dataset.key} columns={columns} filters={filters} viewId={state.viewId} />
                </ExportButton>
              ) : null}
            </div>
          ) : undefined
        }
      >
        {page && dataset ? (
          <>
            <ResultsTable dataset={dataset} page={page} t={t} locale={locale} timeZone={timeZone} />
            <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm">
              {state.cursor ? (
                <a href={builderHref({ ...state, cursor: null, columns })} className="font-medium text-teal-700 hover:underline">{t("REPORTS.FIRST_PAGE")}</a>
              ) : (
                <span />
              )}
              {page.page.nextCursor ? (
                <a href={builderHref({ ...state, columns, cursor: page.page.nextCursor })} className={buttonClass("secondary", "sm")}>{t("COMMON.NEXT")}</a>
              ) : null}
            </div>
          </>
        ) : (
          <EmptyState title={t("REPORTS.START_TITLE")} description={t("REPORTS.START_DESCRIPTION")} />
        )}
      </Card>
    </div>
  );
}
