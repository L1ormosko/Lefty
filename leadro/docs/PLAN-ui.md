# LEADRO — UI/UX Plan (owner direction, 2026-11-29)

Owner direction: pause advanced features. What matters: everything works correctly, simply, with an
interface that feels like a mature product people have used for years — professional on one side,
clear, friendly and pleasant to look at on the other.

## Principles (binding for every screen)
- **One obvious next action per screen.** Primary button top-end; secondary actions in a menu.
- **Show what matters first.** Today's work, what's late, what needs me. Details one click away (drawer).
- **Plain language.** No internal codes, enum names or ids on screen. Status = colour + icon + word.
- **Calm, consistent visuals.** One type scale, 8-px spacing grid, soft surfaces, rounded-xl cards,
  subtle shadows, generous white space, a single accent colour; dense tables only where people scan
  lists (dispatch, jobs). Skeleton loaders, never blank screens; friendly empty states with a next step.
- **Fast feel.** Server components + streaming; optimistic updates for simple toggles; no layout jumps.
- **Works everywhere.** Desktop office screens; technician screens mobile-first with big touch targets
  (≥ 44 px), one-hand reach, works offline-tolerant (Phase 3 sync). RTL (Hebrew) and LTR equal quality.
- **Honest.** "Not configured" for providers, "estimate" where estimated, never fake data.
- **Accessible.** WCAG AA contrast, keyboard, focus, screen-reader labels (already in components/ui).
- **No new business logic in the UI.** Screens call the existing `/api/v1` services / server functions.

## Status
- Step 1 (pilot) built: see docs/DECISIONS.md "UI pilot" and the screenshots in `docs/ui-pilot/` (EN + HE). Demo data: `npm run seed:demo`.
- Step 1b (visual direction applied, 2026-11-30): the pilot restyled to the identity below — see DECISIONS "UI pilot v2" and
  `docs/ui-pilot-v2/` (EN + HE, desktop 1440×900 @2x and iPhone 13).

- Step 2a (2026-12-01): Leads (queues + drawer), Customers (directory + customer page), Recovery (queue + case drawer) and my
  Follow-ups, in the bar as Leads (with Recovery / Follow-ups as section pages) and Customers — see DECISIONS "UI wave 2a" and
  `docs/ui-wave2/` (EN + HE, 1440×900 @2x).
- Step 2b (2026-12-01): Finance (overview, payments, approvals, refunds & adjustments, reconciliation, review flags), Team (directory
  + employee hub: profile, qualifications, training, development, challenges; training catalog), Reports (dashboards + report
  builder with saved views and CSV export) and My account self-service (office `/me`, field app Account tab) — see DECISIONS
  "UI wave 2b" and `docs/ui-wave2/b-*.png` (EN + HE, 1440×900 @2x; field app on iPhone 13).

## Order of work
1. **Pilot (look & feel for owner approval):** refreshed design tokens + components, app shell
   (sidebar, top bar, search, notifications), Manager Home, Jobs list + job drawer, Dispatch board,
   Technician mobile Home + Job screen. Rich demo seed so screens show realistic data. Screenshots EN + HE.
2. After owner feedback: Leads workspace, Customers, Recovery queue, Follow-ups, Shifts, Finance
   (payments, refunds, approvals, reconciliation), Employees/Training/Development, Dashboards & Reports,
   Admin. Technician app: schedule, shift start/end, arrival, completion form, outcome, offline banner.
3. E2E happy paths for each workspace (Playwright), visual check in EN/HE, mobile viewport.

## Visual direction (manager ruling 2026-11-30; owner may change)
Owner feedback: "it must not look like AI made it". Three directions were mocked (`docs/ui-directions/`:
a-control, b-paper, c-brand). Chosen: **C as the identity** — deep teal `#0e3b43` / teal `#14707a`, sun yellow
`#ffc93c` for the one primary action, coral `#ef6b4d` for problems, Rubik for Latin + Hebrew, a deep header band
on the home page — **plus A's per-technician day timeline** (home + dispatch) **plus B's one plain sentence
summarising the day**. Avoid the generic AI look: no row of identical icon-chip stat cards, no "Good morning, X"
hero, no Inter/blue-600, no decorative emoji, no gradients; use a real wordmark, borders over shadows,
tabular numbers, colour-coded job types, domain visuals (timeline, progress bar of the day).
