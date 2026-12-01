import { expect, test, type Page } from "@playwright/test";
import { signIn, text } from "./helpers";
import { readFixture } from "./setup/fixture";

const fixture = readFixture();

/**
 * UI wave 2a happy paths (docs/PLAN-ui.md step 2): a lead is taken, called and turned into a job (in Hebrew, the City
 * Manager's language); a customer is found and opened; a recovery case gets a logged call. Records come from
 * `e2e/setup/seed-wave2a.ts`.
 */

const he = (key: string) => text("he-IL", key);
const en = (key: string) => text("en-US", key);
/** A catalog text with `{placeholders}` as a pattern ("Job #{number} created" -> /Job #.+ created/). */
const pattern = (value: string) => new RegExp(value.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{[a-z]+\}/gi, ".+"));

async function submitDialog(page: Page, title: string, submit: string): Promise<void> {
  const dialog = page.getByRole("dialog", { name: title });
  await dialog.getByRole("button", { name: submit, exact: true }).click();
  await expect(dialog).toBeHidden();
}

test("a lead is taken, contacted and converted into a job (City Manager, Hebrew)", async ({ page }) => {
  await signIn(page, fixture.cityManager, fixture.password);
  await page.getByRole("navigation", { name: he("SHELL.MAIN_NAVIGATION") }).getByRole("link", { name: he("NAV.LEADS"), exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: he("NAV.LEADS") })).toBeVisible();
  await page.getByRole("navigation", { name: he("LEADS.QUEUES") }).getByRole("link", { name: he("LEADS.QUEUE_ALL") }).click();

  await page.getByRole("link", { name: fixture.wave2a.customerName }).click();
  const drawer = page.getByRole("dialog", { name: new RegExp(fixture.wave2a.customerName) });
  await expect(drawer.getByText(fixture.wave2a.leadWork)).toBeVisible();

  // Take it: the viewer is offered first ("Me (…)").
  await drawer.getByRole("button", { name: he("LEAD.ASSIGN"), exact: true }).click();
  await page.getByRole("dialog", { name: he("LEAD.ASSIGN") }).getByLabel(he("LEADS.PERSON")).selectOption({ index: 1 });
  await submitDialog(page, he("LEAD.ASSIGN"), he("LEAD.ASSIGN"));
  await expect(drawer.getByText(he("LEAD.STATUS_ASSIGNED")).first()).toBeVisible();

  // Call: reached.
  await drawer.getByRole("button", { name: he("LEADS.LOG_ATTEMPT"), exact: true }).click();
  await page.getByRole("dialog", { name: he("LEADS.LOG_ATTEMPT") }).getByLabel(he("LEAD.OUTCOME")).selectOption("REACHED");
  await submitDialog(page, he("LEADS.LOG_ATTEMPT"), he("COMMON.SAVE"));
  await expect(drawer.getByText(he("LEAD.STATUS_CONTACTED")).first()).toBeVisible();

  // Qualify, then convert.
  await drawer.getByRole("button", { name: he("LEAD.CHANGE_STATUS"), exact: true }).click();
  await page.getByRole("dialog", { name: he("LEAD.CHANGE_STATUS") }).getByLabel(he("JOBS.NEW_STATUS")).selectOption("QUALIFIED");
  await submitDialog(page, he("LEAD.CHANGE_STATUS"), he("LEAD.CHANGE_STATUS"));
  await expect(drawer.getByText(he("LEAD.STATUS_QUALIFIED")).first()).toBeVisible();

  await drawer.getByRole("button", { name: he("LEAD.CONVERT"), exact: true }).click();
  await submitDialog(page, he("LEAD.CONVERT"), he("LEAD.CONVERT"));
  await expect(drawer.getByText(he("LEAD.STATUS_CONVERTED")).first()).toBeVisible();
  await expect(drawer.getByRole("link", { name: pattern(he("LEADS.OPEN_JOB")) })).toBeVisible();
});

test("a customer is found by name and opened (City Manager)", async ({ page }) => {
  await signIn(page, fixture.cityManager, fixture.password);
  await page.goto("/customers");
  await page.getByLabel(he("CUSTOMER.SEARCH_PLACEHOLDER")).fill(fixture.wave2a.customerName);
  await page.getByRole("button", { name: he("COMMON.SEARCH"), exact: true }).click();
  await page.getByRole("link", { name: fixture.wave2a.customerName }).click();
  await expect(page.getByRole("heading", { level: 1, name: fixture.wave2a.customerName })).toBeVisible();
  await expect(page.getByRole("heading", { name: he("CUSTOMER.ADDRESSES") })).toBeVisible();
  await expect(page.getByText(fixture.wave2a.leadWork)).toBeVisible();
});

test("a recovery case gets a logged call (Lead Operations)", async ({ page }) => {
  await signIn(page, fixture.leadOps, fixture.password);
  await page.getByRole("navigation", { name: en("SHELL.MAIN_NAVIGATION") }).getByRole("link", { name: en("NAV.LEADS"), exact: true }).click();
  await page.getByRole("navigation", { name: en("LEADS.SECTION_NAV") }).getByRole("link", { name: en("NAV.RECOVERY") }).click();
  await expect(page.getByRole("heading", { level: 1, name: en("NAV.RECOVERY") })).toBeVisible();

  await page.getByRole("link", { name: fixture.wave2a.customerName }).click();
  const drawer = page.getByRole("dialog", { name: `${en("RECOVERY.CASE.TITLE")} #${fixture.wave2a.caseNumber}` });
  await expect(drawer.getByText(en("RECOVERY_UI.ESTIMATE")).first()).toBeVisible();

  await drawer.getByRole("button", { name: en("LEADS.LOG_ATTEMPT"), exact: true }).click();
  await page.getByRole("dialog", { name: en("LEADS.LOG_ATTEMPT") }).getByLabel(en("LEAD.OUTCOME")).selectOption("NO_ANSWER");
  await submitDialog(page, en("LEADS.LOG_ATTEMPT"), en("COMMON.SAVE"));
  await expect(drawer.getByText(`${en("LEAD.INTERACTION_CONTACT_ATTEMPT")} · ${en("LEADS.CHANNEL_PHONE")} · ${en("LEAD.OUTCOME_NO_ANSWER")}`)).toBeVisible();
  await expect(drawer.getByText(en("RECOVERY.STATUS.CONTACTING")).first()).toBeVisible();
});
