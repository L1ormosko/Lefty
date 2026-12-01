import type { MessageKey, TranslateFn } from "@/lib/i18n";
import { can } from "@/server/authz";
import { AppError, ForbiddenError, NotFoundError, ValidationError, type Actor } from "@/server/core";
import { getJob, listJobs } from "@/server/jobs";
import { listChargesToConfirm } from "@/server/payments";
import { formatMoney, formatShortDate } from "../../../_lib/format";

/**
 * Read helpers of the finance workspace (spec 5.7). Names and job labels are resolved with the VIEWER's actor for the rows on
 * screen only; a value the viewer may not see stays null and the screen says so. No money is computed here.
 */

export const FINANCE_TABS = ["overview", "payments", "approvals", "corrections", "reconciliation", "flags"] as const;
export type FinanceTab = (typeof FINANCE_TABS)[number];

/** The permission each tab's list needs (the services enforce it again on every read). */
const TAB_PERMISSIONS: Record<Exclude<FinanceTab, "overview">, readonly string[]> = {
  payments: ["finance_payments.view"],
  approvals: ["approvals.view"],
  corrections: ["finance_refunds.view", "finance_adjustments.view"],
  reconciliation: ["finance_reconciliation.view"],
  flags: ["finance_reconciliation.view"],
};

/** The tabs this viewer can open: Overview always (its panels hide themselves), the others by their read permission. */
export async function visibleFinanceTabs(actor: Actor): Promise<FinanceTab[]> {
  const entries = await Promise.all(
    (Object.entries(TAB_PERMISSIONS) as Array<[Exclude<FinanceTab, "overview">, readonly string[]]>).map(async ([tab, permissions]) => {
      const decisions = await Promise.all(permissions.map((permission) => can(actor, permission)));
      return decisions.some((decision) => decision.allowed) ? tab : null;
    }),
  );
  return ["overview", ...entries.filter((tab): tab is Exclude<FinanceTab, "overview"> => tab !== null)];
}

/**
 * "#41 · Water heater leaking" for each job id the viewer can read with its number / title; null when the job's operational
 * fields are outside the viewer's grant (Finance reads jobs through the `financial` field set only).
 */
export async function loadJobLabels(actor: Actor, jobIds: ReadonlyArray<string | null | undefined>): Promise<Map<string, string | null>> {
  const unique = [...new Set(jobIds.filter((id): id is string => typeof id === "string" && id.length > 0))].slice(0, 60);
  const labels = new Map<string, string | null>();
  await Promise.all(
    unique.map(async (id) => {
      try {
        const job = await getJob(actor, id);
        const number = typeof job.number === "number" || typeof job.number === "string" ? `#${job.number}` : null;
        const title = typeof job.title === "string" ? job.title : null;
        labels.set(id, [number, title].filter(Boolean).join(" · ") || null);
      } catch (error) {
        if (error instanceof ForbiddenError || error instanceof NotFoundError) labels.set(id, null);
        else throw error;
      }
    }),
  );
  return labels;
}

/** True when the viewer can read at least one of the jobs on screen (else the Job column says nothing and is left out). */
export const anyJobVisible = (labels: ReadonlyMap<string, string | null>): boolean => [...labels.values()].some((label) => label !== null);

/**
 * How the viewer names a job in the "record payment" / "request adjustment" forms. People who see job numbers type one.
 * Finance reads jobs through the `financial` field set only (no number, no title), so they pick the job from the visits whose
 * money they can see (`listChargesToConfirm`), labelled by date and charged amount.
 */
export type JobChoice = { mode: "number" } | { mode: "choose"; options: Array<{ value: string; label: string }> };

export async function loadJobChoice(actor: Actor, t: TranslateFn, locale: string, timeZone: string): Promise<JobChoice> {
  let charges;
  try {
    charges = await listChargesToConfirm(actor, { state: "all", limit: 60 });
  } catch (error) {
    if (error instanceof ForbiddenError) return { mode: "number" };
    throw error;
  }
  const labels = await loadJobLabels(actor, charges.data.slice(0, 1).map((charge) => charge.jobId));
  if (charges.data.length === 0 || anyJobVisible(labels)) return { mode: "number" };
  const seen = new Set<string>();
  const options: Array<{ value: string; label: string }> = [];
  for (const charge of charges.data) {
    if (seen.has(charge.jobId)) continue;
    seen.add(charge.jobId);
    const amount = charge.chargedAmountMinor !== null ? formatMoney(charge.chargedAmountMinor, charge.currency, locale) : "—";
    options.push({ value: charge.jobId, label: t("FINANCE_UI.VISIT_CHOICE", { date: formatShortDate(charge.occurredAt, locale, timeZone), amount }) });
  }
  return { mode: "choose", options };
}

/** The job behind a number typed by a person ("41" or "#41"), through the jobs search the viewer can use. */
export async function jobIdOfNumber(actor: Actor, text: string | undefined): Promise<string> {
  const number = text?.trim().replace(/^#/, "");
  if (!number || !/^\d{1,9}$/.test(number)) throw new ValidationError({ message: "Enter a job number.", field: "jobNumber" });
  const page = await listJobs(actor, { q: `#${number}`, limit: 5, archived: "exclude" });
  const match = page.data.find((job) => String(job.number) === number) ?? (page.data.length === 1 ? page.data[0] : undefined);
  if (!match) throw new ValidationError({ message: "No job with this number.", field: "jobNumber" });
  return String(match.id);
}

/**
 * Finance refusals in the finance catalog's words: the services name what went wrong with a detail code
 * (`adjustment.currency_mismatch` -> `FINANCE.ERROR.ADJUSTMENT.CURRENCY_MISMATCH`). Null = use the shared text.
 */
export function financeErrorMessage(error: unknown, t: TranslateFn): string | null {
  if (!(error instanceof AppError)) return null;
  if (error instanceof ValidationError && error.field === "jobNumber") return t("FINANCE_UI.ERROR_JOB_NUMBER");
  if (error instanceof ValidationError && error.field === "amountMinor") return t("FINANCE_UI.ERROR_AMOUNT");
  if (error instanceof ForbiddenError && /separation of duties/i.test(error.message)) return t("APPROVAL.SEPARATION_OF_DUTIES");
  for (const detail of error.details ?? []) {
    if (!detail.code || !/^[a-z_]+\.[a-z_]+$/.test(detail.code)) continue;
    const key = `FINANCE.ERROR.${detail.code.toUpperCase()}`;
    const text = t(key as MessageKey);
    if (text !== key) return text;
  }
  return null;
}
