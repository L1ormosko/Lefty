"use server";

import { randomUUID } from "node:crypto";
import { recordAuthzDenial } from "@/server/authz";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/core";
import { createView, createViewSchema, exportReport, runReportSchema } from "@/server/reports";
import type { FormState } from "../../_lib/form-state";
import { requireFullSession } from "../../_lib/page-context";
import { getClientInfo } from "../../_lib/request-client";
import { adminErrorMessage, formValues, parseWith, runAdminAction } from "../admin/_lib/admin-action";

/**
 * Report builder actions: each parses with the reports API's own schema and calls ONE reports service function with the
 * viewer's actor (dataset access, column visibility, row scope and the export permissions are decided there).
 */

/** The definition the form carries: dataset, columns (repeated `col`) and the service filters as JSON. */
function definitionOf(data: FormData): { datasetKey: string | undefined; columns: string[]; filters: Record<string, unknown> } {
  const values = formValues(data);
  let filters: Record<string, unknown> = {};
  try {
    const parsed: unknown = values.filters ? JSON.parse(values.filters) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) filters = parsed as Record<string, unknown>;
  } catch {
    throw new ValidationError({ message: "The filters could not be read.", field: "filters" });
  }
  const columns = data.getAll("col").filter((value): value is string => typeof value === "string" && value !== "");
  return { datasetKey: values.datasetKey, columns, filters };
}

/** Saves the report on screen as a named view of the viewer (`reports.create`). */
export async function saveReportViewAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: ["/reports"],
    run: async ({ actor, ctx, t }, data) => {
      const { name } = formValues(data);
      await createView(actor, ctx, parseWith(createViewSchema, { ...definitionOf(data), scopeOrgUnitId: null, name }));
      return t("REPORTS.VIEW_SAVED");
    },
  });
}

export type ExportResultState = { ok: true; fileName: string; contentType: string; content: string } | { ok: false; error: string };

/**
 * Exports the report on screen as CSV (`reports.export` + the dataset's export permission; the service logs every attempt).
 * The CSV comes back as text and the browser saves it as a file.
 */
export async function exportReportAction(formData: FormData): Promise<ExportResultState> {
  const page = await requireFullSession();
  const client = await getClientInfo();
  const ctx = { correlationId: client.correlationId ?? randomUUID(), actor: page.actor, sourceApp: "WEB" as const };
  try {
    const values = formValues(formData);
    const input = values.viewId ? { viewId: values.viewId } : definitionOf(formData);
    const result = await exportReport(page.actor, ctx, parseWith(runReportSchema, input));
    return { ok: true, fileName: result.fileName, contentType: result.contentType, content: result.content };
  } catch (error) {
    if (error instanceof ForbiddenError || error instanceof NotFoundError) await recordAuthzDenial(page.actor, null, ctx);
    // Over the dataset's cap (or filters the dataset refuses): the service names the `filters` field and exported nothing.
    if (error instanceof ValidationError && error.field === "filters") return { ok: false, error: page.t("REPORTS.EXPORT_NARROW") };
    return { ok: false, error: adminErrorMessage(error, page.t) };
  }
}
