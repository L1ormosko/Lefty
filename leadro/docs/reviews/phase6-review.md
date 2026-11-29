# Phase 6 whole-phase review (enterprise analytics)

Scope: `git diff a025b35..HEAD -- leadro/` restricted to Phase 6: `src/server/analytics`, `src/server/reports`, `src/lib/kpi-*.ts`,
`src/lib/dashboards.ts`, `src/lib/report-csv.ts`, the routes under `/api/v1/analytics/**` and `/api/v1/reports/**`, the migration
`20261127100000_phase6_analytics`, the Phase 6 template / catalog additions and the owner-module exports the report datasets use. (The
same range also contains the Phase 5 review fixes and the Phase 7 schema / catalog; those are out of scope here.)

Phase 6 ran in economy mode (no per-task reviewer), so this is the first independent review of the whole phase. Manager rulings
(DECISIONS.md "Phase 6 Task 1".."Task 5" and the SDD ledger) are not findings; they are listed for the owner in `MILESTONE-6.md`.

Every finding marked as reproduced was shown with a failing test against the real test database (a private `leadro_p6t6_test`)
before the fix. The regression tests are in `tests/phase6-hardening/phase6-review.test.ts`; the volume timings below come from
`tests/phase6-hardening/volume.test.ts` (opt-in, `LEADRO_PERF=1`).

## Findings

| Id | Severity | Where | Status |
|---|---|---|---|
| P6-R1 | Important | `src/server/reports/datasets-finance.ts:47` (`ledgerEntriesDataset`) | Fixed |
| P6-R2 | Important | `src/lib/kpi-aggregation.ts:159-176` (`reduceGroup` RATIO / PER_HOUR), `src/server/analytics/productivity-facts.ts:17` | Fixed |
| P6-R3 | Important | `src/server/ledger/entries.ts:39,65` (`listLedgerEntries`, `getLedgerEntry`; Phase 4) | Fixed by the manager after the review (same helper, list + get; regression test in tests/phase6-hardening) |
| P6-R4 | Minor | `src/server/analytics/engine.ts:136` (`computeKpi` org unit filter) | Fixed |
| P6-R5 | Minor | `src/server/reports/exports.ts:174-179` (count, then rows, READ COMMITTED) | Fixed |
| P6-R6 | Minor | `src/server/analytics/read-client.ts:16-19,36-42` | Fixed |
| P6-R7 | Minor | `src/server/analytics/lead-facts.ts:100-131` (recovery money KPIs) | Fixed |
| P6-R8 | Minor | `src/server/reports/views.ts:139` (`listViews`, one `canInTx` per row) | Fixed |
| P6-R9 | Minor | `src/server/analytics/engine.ts:66-79` (`subtreeOf`, quadratic) | Fixed |
| P6-R10 | Minor | `src/server/analytics/dashboards.ts:175-205` + engine (per-KPI transactions, TS aggregation) | Deferred (measured, SQL aggregation) |
| P6-R11 | Minor | `src/server/analytics/financial-facts.ts:36` (`outstanding_amount` 50,000-row cap over all entries) | Deferred (known, Task 3) |
| P6-R12 | Minor | `src/server/reports/datasets-work.ts:150` (training records by CURRENT placement) | Deferred (owner module's rule) |
| P6-R13 | Minor | `src/server/reports/views.ts:254` (`shareView` role check) | Deferred |

No Critical finding.

### P6-R1 (Important, reproduced): material costs leak through the `ledger_entries` report dataset

Phase 6 Task 3 made every cost figure need `materials.view` with the `cost` field set (`material_costs`, `direct_costs`,
`gross_profit` intersect it via `requiresAlso`), and the manager / COO templates say they "cannot ... see material costs". The
`ledger_entries` dataset, however, only needs `finance_ledger.view` (held by the COO and, scoped, by every unit manager, all with
`reports.view`), and lists `MATERIAL_COST` entries and their reversals with `amountMinor`. Scenario: City Manager A runs
`POST /reports/query { datasetKey: "ledger_entries", columns: ["type","amountMinor"], filters: { type: ["MATERIAL_COST"] } }` and
reads every material cost of the city; the cost KPIs' gate is then pointless (and gross profit = charges - these rows). Anyone
holding `finance_ledger.export` + `reports.export` without the cost set could also export them.
Fix: the ledger module exports `materialCostVisibilityWhere` (cost entries and their reversals only where the caller's
`materials.view` grant reveals `cost`, by the entry's unit / legal-entity snapshot); the dataset applies it as its `accessGate`
(query, saved views and exports alike).

### P6-R2 (Important, reproduced): employee KPIs describe one person when a group is small

`jobs_per_employee` (RATIO) and `employee_productivity` (PER_HOUR) are "group figures only" (catalog, spec 10.3, PLAN-phase6
"employee-level analytics only through the Phase 5 read models"). A group with one technician returns `denominator: 1` and that
person's completed-job count, and `employee_productivity` returns that person's clocked shift hours; grouped by BRANCH (or by DAY,
or for a manager of a one-technician unit) the executive / operational dashboards become a per-employee list, which is exactly what
the rulings exclude. Fix: a row whose group has fewer than `MIN_EMPLOYEES_PER_GROUP` (3) distinct employees is returned with
`value: null`, no numerator / denominator, no record ids, `sampleCount: 0` and `suppressed: true`. Productivity now carries the
employee as the contributor of both jobs and shifts so the distinct count covers both (still never emitted).

### P6-R3 (Important, fixed by the manager): the Phase 4 ledger API shows material cost entries without the cost set

Same root as P6-R1 in the Phase 4 ledger module: `GET /api/v1/finance/ledger` and `/finance/ledger/{id}` return `MATERIAL_COST`
entries to every `finance_ledger.view` holder. Deferred, not fixed here: it is Phase 4 code outside this review's scope and it needs
the owner's ruling on whether unit managers / the COO, who see the unit's ledger "read-only", may see cost lines there (the Phase 4
materials rule says no). The helper added for P6-R1 is the one-line fix (`withinScope(..., materialCostVisibilityWhere(...))`).

### P6-R4 (Minor, reproduced): the KPI endpoint's org unit filter was an existence oracle

`GET /analytics/kpis/{key}?orgUnitId=` answered 400 "Unknown org unit" for a unit that does not exist but 200 with no rows for an
existing unit outside the viewer's scope (the dashboard endpoint already answers both the same). Fix: a unit none of whose subtree is
in the KPI's coverage is the same 400 (an ancestor of the viewer's units still narrows to them); on a dashboard, a unit inside the family
coverage but outside one KPI's narrower coverage gives that KPI empty rows, not an error.

### P6-R5 (Minor, by construction): an export could be silently truncated at the cap

The export counted the rows, then read them with `take: maxExportRows`, both in one READ COMMITTED transaction. Rows committed
between the two statements could make the count `<= cap` while more rows existed, and the COMPLETED file would end at the cap
without saying so. Not reproducible deterministically in a test (needs a concurrent commit between two statements). Fix: read
`cap + 1` rows; more than the cap is REFUSED_TOO_LARGE with the larger of the two counts.

### P6-R6 (Minor): the replica connection was trusted to enforce RLS

With `REPORTING_DATABASE_URL` set, nothing checked that the role is non-superuser and NOBYPASSRLS (the docs only ask for it); a
misconfigured replica user would silently turn every analytics read into a cross-tenant read guarded only by the queries' own
`tenantId` filters. The cached client also ignored a changed URL. Fix: the first reporting transaction of a client checks
`pg_roles` for `current_user` and refuses (error, no data) when the role can bypass RLS; the client is cached per URL.

### P6-R7 (Minor): recovery money KPIs counted cases without an amount

`recovery_confirmed_revenue` and `recovery_estimated_value` added `0` for cases with no recorded / estimated amount, so those cases
inflated `sampleCount` and the record list while the catalog formula sums amounts (and sold revenue already leaves such records
out: "never estimated"). Fix: cases without the amount are left out; catalog text and KPI_DEFINITIONS updated.

### P6-R8, P6-R9 (Minor, performance)

`listViews` ran one `canInTx` per returned view (an N+1 of permission evaluations); it now derives "manages" from the
`reports.manage` scope it already resolved. `subtreeOf` used `Array.includes` inside a BFS (quadratic in the unit count); now a set.

### Deferred Minor findings

- **P6-R10 dashboards.** Each KPI of a dashboard is its own `computeKpi`: access is resolved again on the primary, the reporting
  transaction reloads the tenant and the org tree, and rows are aggregated in TypeScript. Measured below (5.2 s for the executive
  dashboard at 20,000 jobs / 90 days). The fix is the SQL aggregation already recorded as the Task 2 revisit point plus one org tree
  per dashboard; not a correctness issue.
- **P6-R11 outstanding.** The snapshot reads ALL ledger entries in scope, so the 50,000-row cap applies to the tenant's whole
  history (430 ms at 21,000 entries). Known limit (DECISIONS "Phase 6 Task 3"); needs SQL aggregation.
- **P6-R12 training records.** The dataset scopes and filters training records by the employee's CURRENT placement, exactly like the
  training module's own list (copied, not decided). Spec 3 asks historical reports to use the historical assignment; a report of
  "records completed in City A last year" follows people who have since moved. Needs the training module to expose an as-of rule.
- **P6-R13 shares.** `shareView` accepts a role that has any `RolePermission` row of the dataset's view permission, whatever its
  conditions (e.g. a set-qualified grant that opens no dataset). Harmless (sharing hands over a definition only; the runner's own
  access applies, and such a role simply sees nothing) but the check promises more than it proves.

## Checked and found sound

- **Scope of aggregates.** Every loader selects through `context.where` (viewer coverage AND requested subtree AND own filter via
  `withinScope`); records attributed to a unit not on the row (jobs per employee, productivity) also need `unitVisible`. Only TENANT /
  ORG_UNIT grants cover KPIs; set-qualified grants only where the KPI names the set (`dispatch_kpis`); `requiresAlso` intersects.
  Group rows above the scope carry the ancestor id only (ruling). Drill-down ids are ids of in-scope records of one type; no employee
  or shift id leaves the engine (test). Dashboards compute every KPI through the engine; hidden KPIs carry catalog metadata only.
- **Field sets in reports.** Columns copy the owner's field map (`fieldSetIn` throws on an unclassified column); rule 3 (filters /
  date range only through grants revealing the set), the sort fallback to `id` and per-row projection hold (existing tests plus a
  paging check on a nullable sort column, both directions). Customer billing columns need `billing`; job money needs `financial`.
- **KPI definitions.** Formulas in the catalog match the loaders (checked one by one); money is grouped by currency in the
  aggregation key; reversals count under the reversed type in their own period; job / lead / case / ledger KPIs use the record's
  unit snapshot, employee KPIs the PRIMARY placement at the event (spec 3). `KPI_DEFINITIONS.md` drift test passes; compensation and
  commission stay `BLOCKED_ON_SPEC` with no rows.
- **Exports.** `reports.export` (route + service) AND the dataset export permission, scopes intersected; every attempt that reaches
  the data writes a `ReportExport` row and its audit event in one transaction (COMPLETED / REFUSED_TOO_LARGE / FAILED with a stable
  code); permission refusals are audited; CSV text, ids, enums and currency codes beginning with `= + - @ TAB CR` get a leading `'`,
  numbers / money / dates are server-formatted; fields with comma, quote, line break or edge whitespace are quoted. Saved views never
  widen access (re-prepared for the runner every time); sharing is Owner-only by default and audited.
- **Read client.** Read-only transaction on both paths (a write is rejected: test), tenant bound with `set_config(..., true)`;
  authorization always on the primary. The architecture test pins the module's raw SQL.
- **RLS / migration.** The three Phase 6 tables are in the fail-closed DO-block and `tests/db/rls.test.ts`; append-only export log,
  no-delete views, frozen owner / dataset (`tests/db/phase6-schema.test.ts`).

## Measured timings (spec 23.1: measured, not invented)

Environment: this development container, PostgreSQL 16 on the same host, one tenant of the test database seeded by
`tests/phase6-hardening/volume.test.ts` (jobs over 90 days in two cities, 3 technicians, LEAD assignments, one CHARGE per job plus a
reversal per 20 charges, as many leads, shifts = jobs / 5), the Owner as viewer, range 2026-06-01..2026-08-29, KPIs grouped by CITY
and MONTH, one run each (wall clock incl. Prisma and authorization), before the P6-R2 / R7 fixes.

| Operation | 5,000 jobs | 20,000 jobs |
|---|---|---|
| Seeding (createMany) | 3.1 s | 12.2 s |
| Slowest operational KPI (`time_to_assignment`) | 253 ms | 529 ms |
| `dispatch_recommendation_acceptance_rate` | 137 ms | 456 ms |
| `job_volume` / `completed_jobs` | 85 / 76 ms | 306 / 194 ms |
| `lead_volume_by_source` / `lead_conversion_rate_by_source` | 92 / 97 ms | 290 / 329 ms |
| `employee_productivity` / `jobs_per_employee` | 101 / 93 ms | 329 / 260 ms |
| `charged_revenue` (5,250 / 21,000 ledger rows) | 184 ms | 595 ms |
| `gross_profit` | 152 ms | 512 ms |
| `outstanding_amount` (snapshot, all entries) | 123 ms | 430 ms |
| KPIs over empty tables (refunds, recovery, ...) | 12-22 ms | 12-34 ms |
| Executive dashboard | 1.75 s | 5.17 s |
| State / regional dashboard | 1.72 s | 5.58 s |
| Operational dashboard (Owner / City Manager A) | 1.08 s / 0.64 s | 3.78 s / 1.77 s |
| Finance dashboard | 0.97 s | 2.92 s |
| Report query, jobs, one page of 100 | 24 ms | 41 ms |
| Export jobs, 5,000 rows (CSV) | 131 ms | refused (20,000 > cap 10,000), as designed |
| Export ledger entries, 5,250 rows | 151 ms | n/a (job export refused first) |

Reading: single KPIs grow roughly linearly with the rows in range (TypeScript aggregation over selected rows); dashboards are the
sum of their KPIs. `EXPLAIN ANALYZE` of the 21,000-row charged-revenue selection: 45-85 ms in PostgreSQL (the index on
`(tenantId, legalEntityId, occurredAt)` / `(tenantId, type, occurredAt)` is used; the reversal sub-plan hashes the reversed
entries), so most of the time is row transfer and aggregation in Node. Nothing here is a production target: no replica, no
connection pool tuning, one process.

Re-runs at 5,000 jobs after the fixes: dashboards 0.9-2.1 s, single KPIs within the ranges above. One run while another agent's test
suite shared the PostgreSQL server gave 10.6 s for the executive dashboard and 3.2 s for `charged_revenue`: timings on this shared host
are noisy, which is one more reason they are recorded as observations, not targets.
