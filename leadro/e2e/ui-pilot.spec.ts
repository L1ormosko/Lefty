import { expect, test } from "@playwright/test";
import { signIn, text } from "./helpers";
import { readFixture } from "./setup/fixture";

const fixture = readFixture();

/**
 * Smoke of the UI pilot screens (docs/PLAN-ui.md step 1): each page renders for the person it is for, in their language,
 * and stays closed to people it is not for. The seeded e2e tenant has no jobs, so the empty states are what shows.
 */

test("the City Manager sees Home, the jobs list and the dispatch board in Hebrew", async ({ page }) => {
  await signIn(page, fixture.cityManager, fixture.password);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("region", { name: text("he-IL", "HOME.TODAY_NUMBERS") })).toBeVisible();
  await expect(page.getByRole("heading", { name: text("he-IL", "HOME.ATTENTION_TITLE") })).toBeVisible();

  await page.getByRole("link", { name: text("he-IL", "NAV.JOBS"), exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: text("he-IL", "NAV.JOBS") })).toBeVisible();
  await expect(page.getByRole("navigation", { name: text("he-IL", "JOBS.VIEWS") })).toBeVisible();

  await page.getByRole("link", { name: text("he-IL", "NAV.DISPATCH_BOARD"), exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: text("he-IL", "NAV.DISPATCH_BOARD") })).toBeVisible();
  await expect(page.getByText(text("he-IL", "DISPATCH_BOARD.MAP_NOT_CONFIGURED"))).toBeVisible();
});

test("the Technician gets the field app and is kept out of the office lists", async ({ page }) => {
  await signIn(page, fixture.technician, fixture.password);
  await page.goto("/tech");
  await expect(page.getByRole("button", { name: text("en-US", "TECH.START_SHIFT") })).toBeVisible();
  await expect(page.getByRole("navigation", { name: text("en-US", "SHELL.MAIN_NAVIGATION") }).getByRole("link", { name: text("en-US", "TECH.TAB_JOBS") })).toBeVisible();

  for (const screen of ["/jobs", "/dispatch"]) {
    await page.goto(screen);
    await expect(page.getByText(text("en-US", "ADMIN.ACCESS_DENIED_TITLE")), screen).toBeVisible();
  }
});
