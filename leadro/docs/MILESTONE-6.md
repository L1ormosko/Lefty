# Milestone 6 report: Phase 6 (enterprise analytics), BACKEND ONLY

Format follows spec §28.7. This is a working backend prototype. **It is not production-ready and makes no performance, security-review
or readiness claim.** No screen exists for any feature below (UI deferred by the owner): dashboards are JSON read models.

> **Compensation and commission expense KPIs are BLOCKED_ON_SPEC (§28.4)**: they exist in the catalog and always return that status
> with no rows, never a number. No compensation formula was invented.

## 1. Implemented features

- **One KPI catalog** (`src/lib/kpi-catalog.ts`, §13.4): 33 keys (11 operational §13.2, 6 lead / recovery, 2 executive, 14 financial
  §13.1 / §13.3), each with formal definition, formula, source records, period semantics + anchor, org levels, attribution, data-owner
  role, unit (COUNT, RATE, DURATION median, MONEY per currency, RATIO, PER_HOUR) and access (permissions, field set, sets, `requiresAlso`).
  `docs/KPI_DEFINITIONS.md` is generated (`npm run kpi:docs`) and pinned by a drift test. Dispatch efficiency = two keys (acceptance rate,
  decision latency); recovery confirmed vs estimated = two keys (`estimate: true`).
- **KPI engine** (`src/server/analytics`): `computeKpi` resolves access on the PRIMARY, reads facts through the read-only reporting
  client, groups by DAY / WEEK / MONTH / TOTAL in the tenant time zone and by TENANT / STATE / REGION / CITY / BRANCH (current org tree),
  with numerator / denominator, sample counts and up to 50 drill-down ids per row. Ledger-derived money KPIs (reversals under the reversed
  type, in their own period); sold revenue from SOLD outcomes; employee KPIs attributed to the PRIMARY placement at the event (§3).
- **Dashboards** (`src/lib/dashboards.ts` + `dashboards.ts`): executive, state_regional, city_branch, finance, lead, operational; family
  permission opens a dashboard, every KPI is checked on its own (`hidden` otherwise); per-request memo, no cache.
- **Report builder** (`src/server/reports`, §13.5): 9 datasets (jobs, job_outcomes, leads, customers, recovery_cases, follow_up_tasks,
  training_records, payments, ledger_entries) with field sets copied from owners' field maps; paginated scoped query; saved views (own,
  shared by role, archived never deleted); synchronous capped CSV exports (formula-escaped, decimal money per currency, tenant-zone
  instants) with an append-only export log and audit for every attempt.
- **Read client** (`withReportingTenant`): READ ONLY, tenant-bound (RLS); `REPORTING_DATABASE_URL` points it at a replica whose role is
  verified non-superuser / NOBYPASSRLS (review P6-R6).

## 2. Changed files

`git diff a025b35..HEAD -- leadro/` restricted to Phase 6: `src/server/analytics/*`, `src/server/reports/*`, `src/lib/kpi-catalog.ts`,
`src/lib/kpi-aggregation.ts`, `src/lib/kpi-definitions-doc.ts`, `src/lib/dashboards.ts`, `src/lib/report-csv.ts`, `scripts/kpi-docs.ts`,
12 route files under `src/app/api/v1/analytics/**` and `src/app/api/v1/reports/**`, the migration below, permission catalog / role
templates / labels (Task 1), small exports in owner modules (customers, recovery, training, follow-ups; ledger `cost-visibility.ts` from
the review), tests in `tests/analytics`, `tests/reports`, `tests/authz/analytics-catalog.test.ts`, `tests/db/phase6-schema.test.ts`,
`tests/lib/report-csv.test.ts`, `tests/phase6-hardening/*`, docs (ERD, PERMISSIONS 13, ARCHITECTURE, API_REFERENCE, KPI_DEFINITIONS,
DECISIONS "Phase 6 Task 1-5", `reviews/phase6-review.md`, this file).

## 3. Database changes

One migration, `20261127100000_phase6_analytics`: `SavedReportView`, `SavedReportViewShare`, `ReportExport` (append-only), enums
`ReportExportFormat` / `ReportExportStatus`, RLS (fail-closed DO-block), CHECKs, frozen columns, no-delete views, and four indexes on
existing tables (`Job (tenantId, orgUnitId, createdAt)`, `Job (tenantId, orgUnitId, completedAt)`, `Lead (tenantId, orgUnitId,
createdAt)`, `LeadRecoveryCase (tenantId, orgUnitId, outcomeAt)`). The review added no migration.

## 4. API changes (`/api/v1`, reference in `API_REFERENCE.md`)

`GET /analytics/kpis`, `GET /analytics/kpis/{key}`, `GET /analytics/dashboards`, `GET /analytics/dashboards/{id}`;
`GET /reports/datasets`, `POST /reports/query`, `GET|POST /reports/views`, `GET|PATCH /reports/views/{id}`,
`POST /reports/views/{id}/archive`, `POST /reports/views/{id}/shares`, `DELETE /reports/views/{id}/shares/{roleId}`,
`GET|POST /reports/exports`. Review changes: KPI rows may carry `suppressed: true`; `orgUnitId` on a KPI wholly outside the caller's
coverage is the same `400` as an unknown unit; ledger report rows of material costs need the cost set.

## 5. Tests (final run, after the last code commit, private database `leadro_p6t6_test`, PostgreSQL 16)

- `rm -rf .next && npm run typecheck && npm run lint && npm run i18n:check`: pass.
- `npx vitest run` (one process): **200 files, 2,769 passed, 3 skipped (the opt-in volume test), 0 failed** (687 s).
- `npm run build`: pass.
- Review regression tests: `tests/phase6-hardening/phase6-review.test.ts` (10 tests). Volume timings:
  `LEADRO_PERF=1 [LEADRO_PERF_JOBS=20000] npx vitest run tests/phase6-hardening/volume.test.ts`.

## 6. Measured timings (spec 23.1; full table in `reviews/phase6-review.md`)

Development container, PostgreSQL on the same host, one run each, Owner viewer, 90-day range, grouped by CITY and MONTH:

| | 5,000 jobs | 20,000 jobs |
|---|---|---|
| Slowest single KPI | 253 ms (`time_to_assignment`) | 595 ms (`charged_revenue`, 21,000 ledger rows) |
| Executive dashboard | 1.7 s | 5.2 s |
| Finance dashboard | 0.97 s | 2.9 s |
| Report page (100 rows) | 24 ms | 41 ms |
| Export 5,000 jobs / 5,250 ledger rows | 131 / 151 ms | jobs refused over the 10,000 cap (as designed) |

Re-runs at 5,000 jobs after the fixes: dashboards 0.9-2.1 s; one run while another agent's suite shared the server gave 10.6 s
(executive) and 3.2 s (`charged_revenue`): timings on this host are noisy and are not targets.

## 7. Known limitations

- **No worker for large exports**: exports are synchronous and capped (10,000 rows; customers 5,000; ledger 50,000); larger ones are
  refused (logged REFUSED_TOO_LARGE). The Phase 7 queue can carry them later.
- **No replica configured**: `REPORTING_DATABASE_URL` is a seam; without it analytics reads the primary (read-only transactions).
- **SQL aggregation pending**: KPIs aggregate selected rows in TypeScript (bounded 366 days / 50,000 source rows per KPI);
  `outstanding_amount` reads all ledger entries in scope, so large tenants hit the cap (review P6-R11); dashboards are the sum of their
  KPIs (P6-R10).
- **UI deferred**: JSON read models only; labels exist in en-US / es-US / he-IL.
- **Compensation / commission KPIs blocked** (§28.4).
- Employee productivity uses RECORDED shift hours (no shift schedule modelled). Direct costs = material costs only.
- Group roll-up uses the CURRENT org tree; training records follow the CURRENT placement (P6-R12).

## 8. Security implications

Two permission layers (family + per KPI); only TENANT / ORG_UNIT grants cover KPIs; financial KPIs need `financial_reports.view`, cost
KPIs also `materials.view` `cost`, sold revenue also `job_outcomes.view` `financial`. Reports copy owners' field sets, never widen via
saved views, gate filters / sort / cells per row, and audit every export attempt. Exports need `reports.export` + the dataset export
permission (sensitive, MFA for custom roles). Read client is read-only and RLS-bound, replica role verified. Employee KPIs are suppressed
below 3 people. The Phase 4 ledger API now applies the same rule (P6-R3, fixed by the manager after the review).

## 9. Review results (`docs/reviews/phase6-review.md`)

No Critical. Important: P6-R1 material costs via `ledger_entries` (fixed), P6-R2 employee KPIs of one person (fixed), P6-R3 the same
cost leak in the Phase 4 ledger API (fixed by the manager after the review). Minor fixed: P6-R4 org unit oracle, P6-R5 export
truncation race, P6-R6 replica role trust, P6-R7 recovery amounts counted as 0, P6-R8 N+1 in `listViews`, P6-R9 quadratic subtree.
Minor deferred: P6-R10 dashboard cost, P6-R11 outstanding cap, P6-R12 training current placement, P6-R13 share check.

## 10. Decisions for the owner's improvement round

Each is a manager-level choice made to keep moving (DECISIONS "Phase 6 Task 1".."Task 5", the SDD ledger, this review); each is one
template line, catalog entry or constant to change.

Task 1 (schema, catalog, templates)
1. Spec 4.5 has no "Reports" row: `reports.*` follows the 5.x "Reports" navigation (Executive, COO, Lead Ops, Finance, HR) + managers.
2. Managers get no financial dashboard family; local revenue = financial KPIs on their operational dashboard, per their scoped
   `financial_reports.view`. Alt: `analytics_financial.view` scoped.
3. COO: executive + operational families, report builder WITHOUT export. Alt: `reports.export` and / or `analytics_lead.view`.
4. Lead Operations may export (`reports.export`, they hold `leads.export`). Alt: no export.
5. Dispatcher: `analytics_operational.view { set: dispatch_kpis }`, no report builder.
6. HR: report builder (view, create), no dashboard family, no export; Team Leader, Customer Relations, Technician: nothing.
7. Only the Owner shares views (`reports.manage`). Alt: COO / Finance too.
8. One org unit per saved view as scope filter (FK), not a list.
9. Unsharing deletes the share row (audited); views are never deleted.
10. Failed and refused exports are logged too.
11. Permission keys `analytics_<family>.view`; `analytics_financial.view` and `reports.export` sensitive.

Task 2 (catalog + engine)
12. 33 keys; spec "Revenue" = `charged_revenue`; state / region comparisons are `groupBy`, not keys.
13. RATIO unit for jobs per employee; DURATION = median seconds.
14. Lead KPIs visible via `analytics_lead.view` OR `analytics_executive.view`; `lead_response_time` operational OR lead; job volume /
    productivity executive OR operational.
15. Only TENANT / ORG_UNIT scopes cover KPIs (OWN / ASSIGNED / LEGAL_ENTITY fail closed).
16. Dispatch efficiency = acceptance rate + decision latency (two keys), time to assignment separate.
17. Anchors: job KPIs cohorts by `createdAt` (completions by `completedAt`), leads `createdAt`, recovery `outcomeAt`, unassigned jobs
    snapshot; revisit = `currentVisitNumber > 1`; duplicates excluded; conversion = current status CONVERTED; rejected arrivals ignored.
18. Grouping rolls up the CURRENT org tree; group rows above the viewer's scope carry the ancestor id only.
19. Engine signature `computeKpi(actor, key, query)`: access on the primary, data on the read client (no shared transaction).
20. TypeScript aggregation (SQL later); bounds 366 days, 50,000 rows, ids in chunks of 5,000.
21. Drill-down: 50 ids per row + descriptor; denials 403 audited; catalog listing omits invisible KPIs silently.

Task 3 (financial KPIs)
22. Financial gate = `financial_reports.view` base + `requiresAlso` (outcome `financial` for sold revenue; materials `cost` for costs,
    direct costs, gross profit). Alt: also require `finance_ledger.view`.
23. Ledger KPIs: one fact per entry, reversal under the reversed type in its own period; refunds / chargebacks / costs positive.
24. Direct costs = material costs (own key, will diverge). Gross profit = charged - direct costs (no adjustments / refunds).
25. Outstanding is a SNAPSHOT over all entries (50,000-row cap concern).
26. Sold revenue = approved amounts of SOLD outcomes by visit time, current amounts; nulls left out.
27. Reconciliation open = OPEN | ASSIGNED snapshot; resolved = RESOLVED in period.
28. Employee productivity per RECORDED shift hour (no schedule), shift wholly in its start bucket.

Task 4 (dashboards)
29. Six dashboards, family mapping (state_regional / city_branch / operational -> operational family); only `operational` admits
    `dispatch_kpis`.
30. Hidden, not failed; single over-cap KPI reports an error while the rest renders.
31. Default ranges: executive / finance 90 days, state_regional / lead 30, city_branch 14, operational 7.
32. Per-request memo, no cache; KPIs computed sequentially.
33. Report builder rows read via the read client; authz, views and export log on the primary.

Task 5 (reports)
34. Exports returned as a JSON envelope (`defineRoute` is JSON-only), not a raw `text/csv` body.
35. Borrowed export permissions: job_outcomes -> `jobs.export`; recovery / follow-ups -> `leads.export`; training ->
    `employees.export`; payments -> `financial_reports.export`. Alt: own `*.export` actions.
36. OWN / ASSIGNED / set-qualified grants never open a dataset.
37. Caps 10,000 / customers 5,000 / ledger 50,000; 30 s statement budget.
38. CSV: UTF-8 BOM, CRLF, header = column keys, `'` prefix for `= + - @ TAB CR` text; money in major units per row currency.
39. Columns are model scalars (ids, no joins); free-text bodies left out.
40. Export log read: `audit.view` tenant-level sees all, else own rows.

Review (this milestone)
41. **Employee-KPI suppression threshold = 3** distinct employees (`MIN_EMPLOYEES_PER_GROUP`). Alt: 4 like Phase 5's peer position, or
    a tenant setting.
42. **Material cost ledger lines in the Phase 4 ledger API** (P6-R3): manager applied `materialCostVisibilityWhere` to list + get of
    `/finance/ledger` (and decide for balances), or rule that `finance_ledger.view` legitimately reveals cost lines (then the cost KPIs'
    `requiresAlso` could be dropped).
43. KPI `orgUnitId`: an ancestor narrows to the covered units; wholly outside = 400 like unknown (P6-R4).
44. A replica whose role can bypass RLS is refused rather than trusted (P6-R6).

## 11. Remaining tasks

UI for dashboards and the report builder; SQL aggregation + dashboard batching (P6-R10/R11); export worker (Phase 7 queue) for large
exports; a configured replica; owner rulings 41-42 and the deferred minors P6-R12, P6-R13; compensation KPIs once §28.4 is approved.
