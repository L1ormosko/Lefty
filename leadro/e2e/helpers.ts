import { expect, type Locator, type Page } from "@playwright/test";
import { generateTotp, base32Decode, totpTimeStep, TOTP_STEP_SECONDS } from "@/lib/totp";
import enUS from "@/lib/i18n/catalogs/en-US.json";
import heIL from "@/lib/i18n/catalogs/he-IL.json";
import type { E2eUser } from "./setup/fixture";

type Catalog = { messages: Record<string, string> };
const CATALOGS: Record<"en-US" | "he-IL", Catalog> = { "en-US": enUS, "he-IL": heIL };

/**
 * UI text for a catalog key. Specs look text up here instead of hard-coding it, so a wording
 * change in the catalog does not break them; only a renamed or removed key does (loudly).
 */
export function text(locale: keyof typeof CATALOGS, key: string): string {
  const value = CATALOGS[locale].messages[key];
  if (value === undefined) throw new Error(`Unknown message key ${key} in ${locale}`);
  return value;
}

/** Fills and submits the first login step. Returns once the form has been submitted. */
export async function submitCredentials(page: Page, user: E2eUser, password: string, locale: keyof typeof CATALOGS = "en-US"): Promise<void> {
  await page.goto("/login");
  await page.getByLabel(text(locale, "AUTH.COMPANY_CODE")).fill(user.tenantSlug);
  await page.getByLabel(text(locale, "AUTH.EMAIL")).fill(user.email);
  await page.getByLabel(text(locale, "AUTH.PASSWORD")).fill(password);
  await page.getByRole("button", { name: text(locale, "AUTH.SIGN_IN") }).click();
}

/** Signs a user without a second factor in and waits for the workspace. */
export async function signIn(page: Page, user: E2eUser, password: string, locale: keyof typeof CATALOGS = "en-US"): Promise<void> {
  await submitCredentials(page, user, password, locale);
  await expect(page).toHaveURL(/\/$/);
}

/** Newest TOTP step this run already submitted. The server refuses a step it has accepted (replay guard). */
const mfaState = globalThis as { __e2eLastMfaStep?: number };

/**
 * Completes the MFA step with the code an authenticator holding `secretBase32` would show now.
 * The server accepts each 30-second step once, so a second login within the same step waits for
 * the next one instead of being refused.
 */
export async function answerMfaChallenge(page: Page, secretBase32: string): Promise<void> {
  await expect(page).toHaveURL(/\/login\/mfa$/);
  const last = mfaState.__e2eLastMfaStep;
  if (last !== undefined && totpTimeStep(Date.now()) <= last) {
    await page.waitForTimeout((last + 1) * TOTP_STEP_SECONDS * 1000 - Date.now() + 500);
  }
  mfaState.__e2eLastMfaStep = totpTimeStep(Date.now());
  const code = generateTotp(base32Decode(secretBase32), Date.now());
  await page.getByLabel(text("en-US", "AUTH_UI.MFA_CODE_LABEL")).fill(code);
  await page.getByRole("button", { name: text("en-US", "AUTH_UI.MFA_VERIFY") }).click();
  await expect(page).toHaveURL(/\/$/);
}

/**
 * Every link of the main navigation (desktop top bar), in page order: the sections in the bar AND the company set-up
 * screens inside the closed gear menu (hence `a`, not `getByRole("link")`, which skips links that are not shown).
 */
export function navigationLinks(page: Page, locale: keyof typeof CATALOGS = "en-US"): Locator {
  return page.getByRole("navigation", { name: text(locale, "SHELL.MAIN_NAVIGATION") }).locator("a");
}

/** Opens the gear (settings) menu of the top bar, where the company set-up screens are. */
export async function openSettingsMenu(page: Page, locale: keyof typeof CATALOGS = "en-US"): Promise<void> {
  const menu = page.getByRole("navigation", { name: text(locale, "SHELL.MAIN_NAVIGATION") }).locator("details");
  if ((await menu.getAttribute("open")) === null) await menu.locator("summary").click();
}

/** Paths of the navigation links, e.g. `["/", "/admin/employees"]`. */
export async function navigationPaths(page: Page, locale: keyof typeof CATALOGS = "en-US"): Promise<string[]> {
  const hrefs = await navigationLinks(page, locale).evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""));
  return hrefs;
}
