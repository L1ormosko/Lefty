import { expect, test, type Browser, type Page } from "@playwright/test";
import { answerMfaChallenge, submitCredentials, text } from "./helpers";
import { readFixture, type E2eUser } from "./setup/fixture";

const fixture = readFixture();
const w = fixture.wave2b;

/** A fresh browser context per person (no shared cookies), signed in through the MFA step their role requires. */
async function signInWithMfa(browser: Browser, user: E2eUser & { totpSecretBase32: string }): Promise<Page> {
  const context = await browser.newContext({ locale: "en-US" });
  const page = await context.newPage();
  await submitCredentials(page, user, fixture.password);
  await answerMfaChallenge(page, user.totpSecretBase32);
  return page;
}

test.describe.configure({ timeout: 180_000 });

test("the Owner asks for a credit on a job and a finance user approves it; the requester cannot decide it (separation of duties)", async ({ browser }) => {
  const requester = await signInWithMfa(browser, fixture.ceo);
  await requester.goto("/finance?tab=corrections");
  await expect(requester.getByRole("heading", { level: 1, name: text("en-US", "NAV.FINANCE") })).toBeVisible();
  await requester.getByRole("button", { name: text("en-US", "FINANCE_UI.REQUEST_ADJUSTMENT") }).click();
  const form = requester.getByRole("dialog", { name: text("en-US", "FINANCE_UI.REQUEST_ADJUSTMENT") });
  await form.getByLabel(text("en-US", "FINANCE_UI.JOB_NUMBER")).fill(w.jobNumber);
  await form.getByLabel(text("en-US", "FINANCE_UI.DIRECTION")).selectOption("CREDIT");
  await form.getByLabel(text("en-US", "FINANCE_UI.AMOUNT")).fill("25.00");
  await form.getByLabel(text("en-US", "FINANCE_UI.REASON_CODE")).selectOption("goodwill_credit");
  await form.getByLabel(text("en-US", "FINANCE_UI.REASON")).fill("Technician arrived late");
  await form.getByRole("button", { name: text("en-US", "FINANCE_UI.SEND_REQUEST") }).click();
  await expect(requester.getByRole("status").filter({ hasText: text("en-US", "FINANCE_UI.ADJUSTMENT_WAITING") })).toBeVisible();

  // The requester never sees their own request in the decision queue.
  await requester.goto("/finance?tab=approvals");
  await expect(requester.getByText(text("en-US", "FINANCE_UI.QUEUE_EMPTY_TITLE"))).toBeVisible();
  await requester.context().close();

  // Finance never sees job numbers (their grant is the `financial` field set), but the request is in their queue.
  const approver = await signInWithMfa(browser, w.finance2);
  await approver.goto("/finance?tab=approvals");
  const item = approver.getByRole("listitem").filter({ hasText: "Technician arrived late" });
  await expect(item.getByText(text("en-US", "FINANCE_UI.CREDIT_OF").replace("{amount}", "$25.00"))).toBeVisible();
  await item.getByRole("button", { name: text("en-US", "APPROVAL.DECISION.APPROVE") }).click();
  const decision = approver.getByRole("dialog", { name: text("en-US", "FINANCE_UI.APPROVE_TITLE") });
  await decision.getByRole("button", { name: text("en-US", "APPROVAL.DECISION.APPROVE") }).click();
  // Decided: it leaves the queue (the page re-renders without it).
  await expect(item).toHaveCount(0);

  await approver.goto("/finance?tab=corrections");
  const row = approver.getByRole("row").filter({ hasText: "Technician arrived late" });
  await expect(row.getByText(text("en-US", "FINANCE.ADJUSTMENT.STATUS.POSTED"))).toBeVisible();
  await approver.context().close();
});

test("HR assigns a course from the catalog on an employee's Training tab", async ({ browser }) => {
  const page = await signInWithMfa(browser, w.hr);
  await page.goto("/team/training");
  await expect(page.getByRole("cell", { name: w.courseName })).toBeVisible();

  await page.goto(`/team/${w.technicianEmployeeId}?tab=training`);
  await page.getByRole("button", { name: text("en-US", "PEOPLE.ASSIGN_COURSE") }).click();
  const dialog = page.getByRole("dialog", { name: text("en-US", "PEOPLE.ASSIGN_COURSE") });
  await dialog.getByLabel(text("en-US", "PEOPLE.COURSE")).selectOption({ label: w.courseName });
  await dialog.getByRole("button", { name: text("en-US", "COMMON.ASSIGN") }).click();
  await expect(page.getByRole("status").filter({ hasText: text("en-US", "PEOPLE.TRAINING_ASSIGNED") })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: w.courseName }).getByText(text("en-US", "TRAINING.ASSIGNMENT_STATUS.ASSIGNED"), { exact: true })).toBeVisible();
  await page.context().close();
});

test("the Owner opens a dashboard and exports a report as CSV", async ({ browser }) => {
  const page = await signInWithMfa(browser, fixture.ceo);
  await page.getByRole("link", { name: text("en-US", "NAV.REPORTS"), exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: text("en-US", "DASHBOARD.EXECUTIVE") })).toBeVisible();
  await page.getByRole("link", { name: text("en-US", "DASHBOARD.FINANCE") }).click();
  await expect(page.getByRole("heading", { level: 2, name: text("en-US", "DASHBOARD.FINANCE") })).toBeVisible();
  await expect(page.getByText(text("en-US", "KPI.AWAITING_COMPENSATION_POLICY")).first()).toBeVisible();

  await page.getByRole("link", { name: text("en-US", "REPORTS.BUILDER") }).click();
  await page.getByRole("navigation", { name: text("en-US", "REPORTS.STEP_DATASET") }).getByRole("link", { name: text("en-US", "REPORT.DATASET.JOBS"), exact: true }).click();
  await page.getByRole("button", { name: text("en-US", "REPORTS.SHOW_RESULTS") }).click();
  await expect(page.getByRole("cell", { name: "E2E adjustment job" })).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: text("en-US", "REPORTS.EXPORT_CSV") }).click()]);
  expect(download.suggestedFilename()).toMatch(/^jobs-\d{4}-\d{2}-\d{2}\.csv$/);
  await expect(page.getByRole("status").filter({ hasText: text("en-US", "REPORTS.EXPORTED") })).toBeVisible();
  await page.context().close();
});
