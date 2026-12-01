"use client";

import { useState } from "react";
import {
  Avatar,
  Badge,
  BriefcaseIcon,
  Card,
  HomeIcon,
  Menu,
  MenuItem,
  PageHeader,
  RouteIcon,
  SkeletonList,
  Pill,
  SegmentBar,
  Sparkline,
  BarList,
  Figure,
  FigurePanel,
  SunMark,
  Tabs,
  TopNavLink,
  Wordmark,
  Toolbar,
  ActivityTimeline,
  AuditTimeline,
  DetailRow,
  SegmentedNav,
  Checkbox,
  ConfirmDialog,
  DataTable,
  DatePicker,
  Dialog,
  Drawer,
  EmptyState,
  Field,
  FilterPanel,
  FormSection,
  Search,
  Select,
  Sidebar,
  StatusBadge,
  TextInput,
  TopNav,
  UserProfileCard,
  buttonClasses,
  type SortState,
  type StatusTone,
} from "@/components/ui";

interface DemoRow {
  id: string;
  name: string;
  status: StatusTone;
}

const ALL_ROWS: DemoRow[] = [
  { id: "1", name: "Dana Cohen", status: "success" },
  { id: "2", name: "Luis Ortega", status: "warning" },
  { id: "3", name: "Priya Nair", status: "danger" },
  { id: "4", name: "Sam Lee", status: "info" },
  { id: "5", name: "Alex Kim", status: "neutral" },
];
const PAGE_SIZE = 2;

/** Demo-only wiring of every ui component; `dir` is forwarded to portal overlays. */
export function UiGallery({ dir }: { dir: "ltr" | "rtl" }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortState | null>(null);
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const sorted = [...ALL_ROWS].sort((a, b) => {
    if (!sort) return 0;
    const result = a.name.localeCompare(b.name);
    return sort.direction === "asc" ? result : -result;
  });
  const pageRows = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const pageCount = Math.ceil(ALL_ROWS.length / PAGE_SIZE);

  return (
    <div className="space-y-8">
      <div className="overflow-hidden rounded-panel border border-line">
        <TopNav
          start={<Wordmark />}
          center={
            <nav aria-label="Demo sections" className="flex gap-1">
              <TopNavLink href="#" isCurrent>Today</TopNavLink>
              <TopNavLink href="#">Dispatch</TopNavLink>
              <TopNavLink href="#">Jobs</TopNavLink>
            </nav>
          }
          end={<button type="button" className={buttonClasses.onDark}>Rachel</button>}
        />
        <div className="flex items-center gap-4 bg-surface p-4">
          <Wordmark tone="dark" />
          <SunMark size={32} />
          <span className="text-sm text-ink-muted">Wordmark on white, the sun mark alone (favicon shape).</span>
        </div>
      </div>
      <PageHeader eyebrow="Monday, November 30" title="34 visits today, 10 still without a technician." description="Page header with one primary (sun) action." actions={<button type="button" className={buttonClasses.primary}>Assign today’s work</button>} />
      <Card title="Progress of the day">
        <p className="text-[2rem] font-semibold leading-none">11 / 34</p>
        <SegmentBar
          className="mt-4"
          label="11 of 34 done, 4 in the field, 9 planned, 10 without a technician"
          segments={[
            { id: "done", label: "Done", value: 11, display: "11", colorClass: "bg-teal" },
            { id: "field", label: "In the field", value: 4, display: "4", colorClass: "bg-sun" },
            { id: "planned", label: "Planned", value: 9, display: "9", colorClass: "bg-teal-200" },
            { id: "none", label: "No technician", value: 10, display: "10", colorClass: "bg-coral" },
          ]}
        />
      </Card>
      {/* UI wave 2b: dashboard panels drawn with plain SVG / elements (no chart library). */}
      <FigurePanel label="Finance totals" columns={3}>
        <Figure label="Charged revenue" value="$32,369.00" note="77 records counted" aside={<Sparkline values={[12, 18, 15, 22, 27]} label="Trend of charged revenue over the range" />} />
        <Figure label="Collected revenue" value={["$23,159.00", "€1,200.00"]} note="One line per currency, never summed" />
        <Figure label="Open reconciliation exceptions" value="48" hot href="#" />
        <Figure label="Open recovery value" value="$8,677.00" tag={<Pill tone="field">Estimate</Pill>} />
        <Figure label="Refunds" value="—" note="Nothing recorded in this period" />
      </FigurePanel>
      <Card title="Charged revenue by state">
        <BarList
          label="Charged revenue by state"
          items={[
            { id: "tx", label: "Texas", value: 27112, display: "$27,112.00" },
            { id: "fl", label: "Florida", value: 5257, display: "$5,257.00", note: "38 records counted" },
          ]}
        />
      </Card>
      <div className="flex flex-wrap items-center gap-6 rounded-panel border border-line bg-surface p-4">
        <Sparkline values={[0.6, 0.7, null, 0.8, 0.75]} label="Trend with a gap" />
        <Sparkline values={[5, 3, 4, 2]} tone="coral" label="Falling trend" />
        <span className="text-sm text-ink-muted">Sparklines: a gap for a period without data; mirrored in RTL.</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone="done">Completed</Pill>
        <Pill tone="field">In progress</Pill>
        <Pill tone="problem">25 min late</Pill>
        <Pill tone="planned">Scheduled</Pill>
        <Pill tone="idle">Cancelled</Pill>
        {(["bg-kind-1", "bg-kind-2", "bg-kind-3", "bg-kind-4", "bg-kind-5", "bg-kind-6"] as const).map((kind) => (
          <span key={kind} aria-hidden="true" className={`h-8 w-1 rounded-full ${kind}`} />
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={buttonClasses.primary}>Primary</button>
        <button type="button" className={buttonClasses.secondary}>Secondary</button>
        <button type="button" className={buttonClasses.ghost}>Ghost</button>
        <button type="button" className={buttonClasses.danger}>Danger</button>
      </div>
      <Card title="Card title" description="Card description" action={<Badge variant="brand">3</Badge>}>
        <div className="flex flex-wrap items-center gap-3">
          <Avatar name="Dana Cohen" />
          <Avatar name="Luis Ortega" size="sm" />
          <Badge>Normal</Badge>
          <Badge variant="danger">Urgent</Badge>
          <Badge variant="outline">#1042</Badge>
          <Menu trigger={<span className={buttonClasses.secondary}>More</span>}>
            <MenuItem href="#">Reschedule</MenuItem>
            <MenuItem>Cancel job</MenuItem>
          </Menu>
        </div>
      </Card>
      <Tabs label="Views" items={[{ id: "a", label: "All", href: "#", isCurrent: true, count: 60 }, { id: "b", label: "Unassigned", href: "#", isCurrent: false, count: 4 }]} />
      <Toolbar label="Filters" end={<button type="button" className={buttonClasses.ghost}>Reset</button>}>
        <TextInput aria-label="Search" placeholder="Search" className="w-56" />
      </Toolbar>
      <SegmentedNav label="Leads section" items={[{ id: "leads", label: "Leads", href: "#", isCurrent: true }, { id: "recovery", label: "Recovery", href: "#", isCurrent: false }, { id: "follow-ups", label: "Follow-ups", href: "#", isCurrent: false }]} />
      <Card title="Lead drawer parts (UI wave 2a)">
        <div className="space-y-3">
          <DetailRow label="Contact"><p className="font-medium">Brenda Collins</p><p className="text-ink-muted" dir="ltr">(214) 555-0180</p></DetailRow>
          <DetailRow label="Next follow-up"><p className="font-medium text-coral-ink">Today, 9:30 AM · 40 minutes ago</p></DetailRow>
        </div>
        <div className="mt-5">
          <ActivityTimeline
            label="Contact history"
            entries={[
              { id: "1", title: "Contact attempt · Phone call", actor: "Priya Shah", timestampLabel: "Nov 30, 10:12 AM", timestampIso: "2026-11-30T16:12:00Z", tone: "sun", badge: <Pill tone="field">In progress</Pill> },
              { id: "2", title: "Contact attempt · Phone call · Left a voicemail", actor: "Rachel Morgan", timestampLabel: "Nov 30, 8:05 AM", timestampIso: "2026-11-30T14:05:00Z", tone: "coral", body: "Left a voicemail with our number." },
              { id: "3", title: "Status: Assigned", actor: "Rachel Morgan", timestampLabel: "Nov 30, 8:01 AM", timestampIso: "2026-11-30T14:01:00Z" },
            ]}
          />
        </div>
      </Card>
      <Card title="Loading"><SkeletonList label="Loading…" rows={2} /></Card>
      <div className="flex h-72 overflow-hidden rounded border border-line">
        <Sidebar
          label="Main"
          header={<strong>LEADRO</strong>}
          groups={[
            { id: "main", items: [{ id: "dash", label: "Home", href: "#", isCurrent: true, icon: <HomeIcon /> }] },
            {
              id: "ops",
              label: "Operations",
              items: [
                { id: "jobs", label: "Jobs", href: "#", icon: <BriefcaseIcon /> },
                { id: "dispatch", label: "Dispatch", href: "#", icon: <RouteIcon /> },
              ],
            },
          ]}
          footer={<UserProfileCard name="Dana Cohen" subtitle="Manager" />}
        />
        <div className="flex-1">
          <TopNav
            start={<span className="font-semibold">Dashboard</span>}
            center={
              <Search
                value={query}
                onValueChange={setQuery}
                onSearch={() => {}}
                label="Search"
                placeholder="Search…"
                submitLabel="Search"
              />
            }
            end={<StatusBadge tone="success" label="Online" />}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(["success", "warning", "danger", "info", "neutral"] as const).map((tone) => (
          <StatusBadge key={tone} tone={tone} label={tone} />
        ))}
      </div>

      <FilterPanel title="Filters" applyLabel="Apply" resetLabel="Reset" onApply={() => {}} onReset={() => {}}>
        <Field label="Status">
          {(props) => (
            <Select
              {...props}
              placeholder="Any"
              options={[
                { value: "open", label: "Open" },
                { value: "closed", label: "Closed" },
              ]}
            />
          )}
        </Field>
        <Field label="From date">{(props) => <DatePicker {...props} />}</Field>
      </FilterPanel>

      <DataTable
        caption="Demo people"
        columns={[
          { key: "name", header: "Name", sortable: true, cell: (row: DemoRow) => row.name },
          {
            key: "status",
            header: "Status",
            cell: (row: DemoRow) => <StatusBadge tone={row.status} label={row.status} />,
          },
        ]}
        rows={pageRows}
        getRowId={(row) => row.id}
        sort={sort}
        onSortChange={setSort}
        pagination={{
          page,
          pageSize: PAGE_SIZE,
          totalItems: ALL_ROWS.length,
          onPageChange: setPage,
          labels: { navigation: "Pagination", previous: "Previous", next: "Next", status: `Page ${page} of ${pageCount}` },
        }}
        emptyState={<EmptyState title="No people" description="Add someone to get started." />}
      />

      <FormSection title="Profile" description="Grouped form fields.">
        <Field label="Full name" hint="As on their ID" required>
          {(props) => <TextInput {...props} defaultValue="Dana Cohen" />}
        </Field>
        <Field label="Email" error="Enter an email like name@example.com" required>
          {(props) => <TextInput {...props} type="email" defaultValue="not-an-email" />}
        </Field>
        <Checkbox label="Send me notifications" description="You can change this later." />
      </FormSection>

      <AuditTimeline
        label="History"
        entries={[
          { id: "1", title: "Lead created", actor: "Dana Cohen", timestampLabel: "Nov 1, 09:00", timestampIso: "2026-11-01T09:00:00Z" },
          { id: "2", title: "Assigned to Luis", actor: "Dana Cohen", timestampLabel: "Nov 1, 09:05", timestampIso: "2026-11-01T09:05:00Z", description: "Region match." },
        ]}
      />

      <EmptyState
        title="Nothing here yet"
        description="Create your first item to see it listed."
        action={<button className={buttonClasses.primary}>Create item</button>}
      />

      <div className="flex gap-2">
        <button className={buttonClasses.secondary} onClick={() => setDialogOpen(true)}>
          Open dialog
        </button>
        <button className={buttonClasses.secondary} onClick={() => setDrawerOpen(true)}>
          Open drawer
        </button>
        <button className={buttonClasses.danger} onClick={() => setConfirmOpen(true)}>
          Delete…
        </button>
      </div>

      <Dialog
        open={dialogOpen}
        dir={dir}
        onClose={() => setDialogOpen(false)}
        title="Dialog title"
        description="Dialog description."
        closeLabel="Close"
        footer={<button className={buttonClasses.primary} onClick={() => setDialogOpen(false)}>Save</button>}
      >
        <Field label="Note">{(props) => <TextInput {...props} />}</Field>
      </Dialog>
      <Drawer open={drawerOpen} dir={dir} onClose={() => setDrawerOpen(false)} title="Drawer title" closeLabel="Close">
        <p className="text-sm">Drawer content.</p>
      </Drawer>
      <ConfirmDialog
        open={confirmOpen}
        dir={dir}
        destructive
        title="Delete this item?"
        description="This cannot be undone."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={() => setConfirmOpen(false)}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
