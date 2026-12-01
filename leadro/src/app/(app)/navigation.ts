import type { MessageKey } from "@/lib/i18n";
import { can, resolveScope } from "@/server/authz";
import type { Actor } from "@/server/core";
import { withTenant } from "@/server/db";

/**
 * One entry of the workspace navigation (§5). This file is the single place that says which
 * screens exist in the top bar, which section they belong to and what each one requires.
 *
 * Two places (docs/PLAN-ui.md "Visual direction"): the `bar` — the day-to-day sections in the deep-teal top bar, in the
 * order people work (Today, Dispatch, Jobs, Leads, Customers, Finance, Team, then the field app) — and `settings`, the
 * company set-up screens behind the gear menu at the end of the bar.
 */
export type NavigationGroupId = "bar" | "settings";

/** Where the links go, in order, with a heading for the menu (the bar has none). */
export const NAVIGATION_GROUPS: ReadonlyArray<{ id: NavigationGroupId; labelKey?: MessageKey }> = [
  { id: "bar" },
  { id: "settings", labelKey: "NAV.SETTINGS" },
];

export interface NavigationItem {
  id: string;
  labelKey: MessageKey;
  href: string;
  /** The bar or the settings menu. */
  group: NavigationGroupId;
  /** Catalog permission (`module.action`) needed to see the item; omitted = every signed-in user. */
  permission?: string;
  /**
   * Scope-aware rule for administration screens (instead of `permission`): visible with a
   * non-OWN `<module>.view` scope or the module's administrative permission.
   */
  adminModule?: { module: string; adminPermission: string; /** The screen shows tenant-level records, so only a TENANT-scoped grant is useful. */ tenantLevel?: boolean };
  /**
   * Office workspace screens (jobs list, dispatch board): visible with the permission over a unit or wider (TENANT,
   * LEGAL_ENTITY, ORG_UNIT). A Technician holds `jobs.view` over ASSIGNED jobs only; their screen is the field app.
   */
  unitScopedPermission?: string;
  /** Visible with ANY of these catalog permissions (Reports: the report builder or one of the dashboard families). */
  anyPermission?: readonly string[];
  /**
   * The bar section this screen belongs to (UI wave 2a): the bar shows the section once (`leads`) and its pages appear as
   * a switcher on the page itself (Leads · Recovery · Follow-ups). When the person cannot see the parent, the child takes
   * its own place in the bar, so a permission is never hidden behind a section they cannot open.
   */
  parent?: string;
  /** Field app: visible to people with an employee record who may record their own shift. */
  fieldWorker?: boolean;
  /**
   * False while the destination page does not exist yet. Such items are defined here so their
   * permission rule is settled and tested, but they are never shown: a link to a 404 is worse
   * than no link. The task that builds the page flips this to true.
   */
  isAvailable: boolean;
}

/** The report builder, or any dashboard family (spec 13.1-13.3): what opens /reports. */
const REPORTS_PERMISSIONS = ["reports.view", "analytics_executive.view", "analytics_operational.view", "analytics_financial.view", "analytics_lead.view"] as const;

export const NAVIGATION_ITEMS: readonly NavigationItem[] = [
  { id: "overview", labelKey: "NAV.TODAY", href: "/", group: "bar", isAvailable: true },
  // UI pilot (docs/PLAN-ui.md step 1): the office workspace and the technician's field app.
  { id: "dispatch", labelKey: "NAV.DISPATCH", href: "/dispatch", group: "bar", unitScopedPermission: "dispatch.view", isAvailable: true },
  { id: "jobs", labelKey: "NAV.JOBS", href: "/jobs", group: "bar", unitScopedPermission: "jobs.view", isAvailable: true },
  // Sections of the identity that have no screen yet (PLAN-ui step 2): rules settled, links hidden until they exist.
  // UI wave 2a: the Lead Operations workspace (§5.6): leads, with recovery and follow-ups as pages of the same section.
  { id: "leads", labelKey: "NAV.LEADS", href: "/leads", group: "bar", unitScopedPermission: "leads.view", isAvailable: true },
  { id: "recovery", labelKey: "NAV.RECOVERY", href: "/recovery", group: "bar", parent: "leads", unitScopedPermission: "recovery.view", isAvailable: true },
  { id: "follow-ups", labelKey: "NAV.FOLLOW_UPS", href: "/follow-ups", group: "bar", parent: "leads", unitScopedPermission: "follow_ups.view", isAvailable: true },
  { id: "customers", labelKey: "NAV.CUSTOMERS", href: "/customers", group: "bar", unitScopedPermission: "customers.view", isAvailable: true },
  { id: "finance", labelKey: "NAV.FINANCE", href: "/finance", group: "bar", unitScopedPermission: "finance_payments.view", isAvailable: true },
  // Team = the employee directory (an administration screen with a scope-aware rule: a Technician's own record is not a team).
  { id: "employees", labelKey: "NAV.TEAM", href: "/team", group: "bar", adminModule: { module: "employees", adminPermission: "employees.edit" }, isAvailable: true },
  // UI wave 2b: dashboards and the report builder (spec Part 13).
  { id: "reports", labelKey: "NAV.REPORTS", href: "/reports", group: "bar", anyPermission: REPORTS_PERMISSIONS, isAvailable: true },
  { id: "my-day", labelKey: "NAV.MY_DAY", href: "/tech", group: "bar", fieldWorker: true, isAvailable: true },
  // Company set-up (Task 8), behind the gear menu. Their visibility is scope-aware (see `canSeeAdminModule`): a
  // Technician holds employees.view / localization.view over their OWN record only, which must not
  // surface the employee directory or the translation editor.
  { id: "company", labelKey: "NAV.COMPANY_OVERVIEW", href: "/admin/company", group: "settings", adminModule: { module: "company_settings", adminPermission: "company_settings.configure", tenantLevel: true }, isAvailable: true },
  { id: "organization", labelKey: "NAV.ORGANIZATION", href: "/admin/organization", group: "settings", adminModule: { module: "organization", adminPermission: "organization.manage" }, isAvailable: true },
  { id: "users", labelKey: "NAV.USERS", href: "/admin/users", group: "settings", adminModule: { module: "users", adminPermission: "users.manage" }, isAvailable: true },
  { id: "roles", labelKey: "NAV.ROLES_AND_ACCESS", href: "/admin/roles", group: "settings", adminModule: { module: "permissions", adminPermission: "permissions.manage" }, isAvailable: true },
  { id: "audit", labelKey: "NAV.AUDIT_LOG", href: "/admin/audit", group: "settings", permission: "audit.view", isAvailable: false },
  { id: "localization", labelKey: "NAV.LOCALIZATION", href: "/admin/localization", group: "settings", adminModule: { module: "localization", adminPermission: "localization.configure", tenantLevel: true }, isAvailable: true },
];

/**
 * Whether the actor holds `permission` over a unit or wider (TENANT, LEGAL_ENTITY or ORG_UNIT scope).
 * OWN is the person's own record; ASSIGNED is "records assigned to me" (jobs, leads): neither makes a
 * directory, an office list or a board worth showing. Re-read on every call (§25.5).
 */
export async function holdsUnitScope(actor: Actor, permission: string): Promise<boolean> {
  const scope = await withTenant(actor.tenantId, (tx) => resolveScope(tx, actor, permission));
  return scope.parts.some((part) => part.type === "TENANT" || part.type === "LEGAL_ENTITY" || part.type === "ORG_UNIT");
}

/**
 * Whether an administration module belongs in this actor's navigation: they hold `<module>.view`
 * over at least one scope beyond their own record (tenant, legal entity or org unit), or hold the module's administrative permission outright. Capability checks alone
 * ignore data scope, so a Technician (view of their own record) would wrongly qualify.
 * Decided from granted permissions only (never role names, §4.2) and re-read on every call (§25.5).
 */
export async function canSeeAdminModule(actor: Actor, module: string, adminPermission: string, tenantLevel = false): Promise<boolean> {
  // Tenant-level screens (company profile, translations) reject unit-scoped grants in their
  // services, so a unit-scoped `view` must not surface the link (it would lead to access denied).
  if (tenantLevel) return (await can(actor, `${module}.view`, {})).allowed;
  if (await holdsUnitScope(actor, `${module}.view`)) return true;
  return (await can(actor, adminPermission)).allowed;
}

/** The field app is for people who work jobs: an employee record and the right to record their own shift. */
export async function isFieldWorker(actor: Actor): Promise<boolean> {
  return actor.employeeId !== null && (await can(actor, "shifts.create")).allowed;
}

async function isVisible(actor: Actor, item: NavigationItem): Promise<boolean> {
  if (item.adminModule) return canSeeAdminModule(actor, item.adminModule.module, item.adminModule.adminPermission, item.adminModule.tenantLevel);
  if (item.unitScopedPermission) return holdsUnitScope(actor, item.unitScopedPermission);
  if (item.fieldWorker) return isFieldWorker(actor);
  if (item.anyPermission) return (await Promise.all(item.anyPermission.map((permission) => can(actor, permission)))).some((decision) => decision.allowed);
  return !item.permission || (await can(actor, item.permission)).allowed;
}

/**
 * The items this actor may see, decided on the server from granted permissions only (never from
 * role names, §4.2). Each check re-reads the database (§25.5), so a revoked grant disappears on
 * the next page load. Hiding a link is a convenience: every destination page and API route still
 * enforces the permission itself.
 *
 * `items` is injectable so tests can exercise the permission rules of not-yet-built pages.
 */
export async function getNavigation(
  actor: Actor,
  items: readonly NavigationItem[] = NAVIGATION_ITEMS,
): Promise<NavigationItem[]> {
  const candidates = items.filter((item) => item.isAvailable);
  const allowed = await Promise.all(candidates.map((item) => isVisible(actor, item)));
  return candidates.filter((_, index) => allowed[index]);
}

/**
 * The bar as people see it (UI wave 2a): a child item (`parent`) folds into its visible parent, which then stands for the
 * whole section (`sectionHrefs` marks it current on every page of the section). A child whose parent is not visible keeps
 * its own place. Pure: works on the already-filtered `getNavigation` result.
 */
export function foldSections(visible: readonly NavigationItem[]): Array<NavigationItem & { sectionHrefs: string[] }> {
  const shownIds = new Set(visible.map((item) => item.id));
  return visible
    .filter((item) => !item.parent || !shownIds.has(item.parent))
    .map((item) => ({ ...item, sectionHrefs: [item.href, ...visible.filter((child) => child.parent === item.id).map((child) => child.href)] }));
}

/** The visible pages of one bar section, parent first (the switcher at the top of Leads, Recovery and Follow-ups). */
export function sectionPages(visible: readonly NavigationItem[], sectionId: string): NavigationItem[] {
  return visible.filter((item) => item.id === sectionId || item.parent === sectionId);
}
