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

UI pilot additions (docs/PLAN-ui.md): **Card** (the standard surface), **StatCard** (one headline number,
optionally a link), **PageHeader** (h1 + description + the one primary action), **Tabs** (link tabs with
`aria-current` and counts), **Avatar** (initials), **Badge** (non-status labels: priority, counts),
**Toolbar** (labelled group of filters), **Menu**/**MenuItem** (native `<details>` disclosure, no script,
no ARIA menu promises), **Skeleton**/**SkeletonList** (loading placeholders), and icons in `icons.tsx`.
`buttonClass(variant, size)` gives `primary | secondary | ghost | danger` in `sm | md | lg` (lg = 48 px
touch target); `buttonClasses.*` stays for existing callers. No Toast: actions report inline in a polite
live region next to the control, which is announced and does not disappear before it is read.

Forms: `<Field label error hint required>{(controlProps) => <TextInput {...controlProps} />}</Field>`
links label, hint and error to the control via `aria-describedby` / `aria-invalid`.

## Tokens
Defined in `tailwind.config.ts`: `canvas surface(.subtle/.sunken) line ink(.muted/.subtle) brand success
warning danger info neutral`, shadows `card raised overlay`. One accent (`brand`); neutrals carry the rest.
Cards are `rounded-xl`, controls and buttons `rounded-lg`; spacing in 8-px steps. Fonts: Inter + Heebo
(Hebrew) via next/font in the root layout, then the system stack.
Status colours have `DEFAULT` (text), `soft` (background), `line` (border). Text/background pairs
used here are ≥ 4.5:1 (e.g. ink on surface 16:1, white on brand-600 6.7:1, status text on its soft
background 5.3–7:1).

## Dev gallery and tests
- `src/app/dev/ui` shows every component in LTR and RTL; it 404s in production.
- Component tests (`*.test.tsx`) use Vitest + Testing Library with `// @vitest-environment jsdom`
  at the top of each file; the default environment stays `node` for DB tests.
