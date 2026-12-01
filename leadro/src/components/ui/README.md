# components/ui — design-system primitives

Reusable, presentation-only React components (spec §24, accessibility §23.4). No data fetching,
no auth, no navigation logic. Import from `@/components/ui` (the `index.ts`).

## Rules every component follows
- **All visible text arrives via props** (already translated). Components hold no user-facing
  strings. Only non-linguistic glyphs (`×`, `*`) are inline and are `aria-hidden`.
- **Logical CSS only** (`ms-/me-/ps-/pe-/start-/end-/text-start/border-s`), so `dir="rtl"` works with
  no per-component code. Directional icons flip with the `rtl:` variant.
- **Never colour alone**: `StatusBadge` and `FieldError` always pair colour with icon + text;
  sortable headers expose `aria-sort`.
- **Keyboard**: visible focus ring (`focusRing` in `cx.ts`); `Dialog`/`ConfirmDialog`/`Drawer` share
  `Overlay` (portal, focus trap, Escape, focus restore, backdrop click).
- **Controlled**: `DataTable`, `Pagination`, `Search`, `FilterPanel` own no data state; they emit
  changes so server-side paging/sorting can be wired later.

## Components
Sidebar (flat `items` or labelled `groups`, icons), TopNav (start/center/end slots), Search, FilterPanel,
DataTable, Pagination, StatusBadge, UserProfileCard, Dialog, ConfirmDialog (destructive variant, focus
starts on Cancel), Drawer (`subtitle`, `width="wide"`), Field/Label/FieldError/FormSection, TextInput,
Select, Checkbox, DatePicker (native `<input type=date>`), AuditTimeline, EmptyState (optional `icon`).

UI pilot additions (docs/PLAN-ui.md): **Card** (the standard surface), **PageHeader** (h1 + description + the one primary action), **Tabs** (link tabs with
`aria-current` and counts), **Avatar** (initials), **Badge** (non-status labels: priority, counts),
**Toolbar** (labelled group of filters), **Menu**/**MenuItem** (native `<details>` disclosure, no script,
no ARIA menu promises), **Skeleton**/**SkeletonList** (loading placeholders), and icons in `icons.tsx`.
Visual direction (PLAN-ui "Visual direction"): **Wordmark** / **SunMark** (inline SVG logo), **TopNav** (the deep-teal bar)
+ **TopNavLink**, **Pill** (status word in done / field / problem / planned / idle colours), **SegmentBar** (parts of a whole with
a legend that repeats every number). `StatCard` was removed on purpose: no rows of identical icon-chip number cards.
UI wave 2a: **SegmentedNav** (the pages of one section as a pill switcher; nothing for a single page), **ActivityTimeline** (contact
attempts, notes and status changes with a tone dot, an optional pill, free text with `dir="auto"` and an inline action), **DetailRow**
(label column + value, the drawer fact row) and `MailIcon`.
`buttonClass(variant, size)` gives `primary` (sun yellow — the ONE main action of a screen) `| secondary | ghost | danger | onDark`
in `sm | md | lg` (lg = 56 px touch target); `buttonClasses.*` stays for existing callers. No Toast: actions report inline in a polite
live region next to the control, which is announced and does not disappear before it is read.

Forms: `<Field label error hint required>{(controlProps) => <TextInput {...controlProps} />}</Field>`
links label, hint and error to the control via `aria-describedby` / `aria-invalid`.

UI wave 2b: **Sparkline** (inline-SVG trend, an `img` with a text summary, gaps for missing periods, mirrored in RTL), **BarList**
(name, thin bar, formatted value: comparisons of one unit / currency), **FigurePanel** + **Figure** (several big numbers in ONE
bordered panel; several currencies = several lines; optional tag, note and trend).

## Tokens
Defined in `tailwind.config.ts`: `deep` (brand ground), `teal` (accent; `brand-*` is the same scale), `sun` (primary action only),
`coral` (problems; `coral-ink` for small text), `canvas surface(.subtle/.sunken) line ink(.muted/.subtle)`, status `success warning
danger info neutral` (`DEFAULT` text, `soft` background, `line` border), job-type colours `kind-1..6`. Borders over shadows (`shadow-card`
is none; `shadow-overlay` for menus and drawers), `rounded-panel` (14 px) surfaces, `rounded-full` buttons and pills, `rounded-lg`
inputs, 8-px spacing. Font: Rubik (Latin + Hebrew) via next/font in the root layout; tabular numbers by default.
Text pairs are ≥ 4.5:1: ink on canvas 13.8:1, ink-muted on white 6.3:1, deep on sun 7.9:1, white on teal 5.8:1, white on deep 12.2:1,
pill texts on their soft fills 5.4–7.1:1; control borders (`line-strong`) 3:1.

## Dev gallery and tests
- `src/app/dev/ui` shows every component in LTR and RTL; it 404s in production.
- Component tests (`*.test.tsx`) use Vitest + Testing Library with `// @vitest-environment jsdom`
  at the top of each file; the default environment stays `node` for DB tests.
