import { test, expect, type Page } from "@playwright/test";

const PASSWORD = "Pathw0rd!";
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

/**
 * Registers through the real UI in the browser so the test uses the same DNS and
 * network path as the app itself. (Playwright's APIRequestContext ignores the
 * browser's host-resolver override, which breaks live runs from networks that
 * cannot reach the default alias IP.) Cleanup deletes the account from inside
 * the page so the session cookie is sent automatically.
 */
async function freshAccount(page: Page) {
  const email = `hardening-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
  await page.goto("/register");
  await page.locator("#reg-name").fill("Hardening King");
  await page.locator("#reg-email").fill(email);
  await page.locator("#reg-password").fill(PASSWORD);
  await page.locator("#reg-tz").fill("Africa/Lagos");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/overview");
  await expect(page.getByRole("heading", { name: "Welcome back, Hardening King" })).toBeVisible();
  return {
    email,
    cleanup: async () => {
      await page.evaluate(
        async ({ email, password }) => {
          await fetch("/api/account/delete", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ email, password, confirm: "DELETE" }),
          }).catch(() => undefined);
        },
        { email, password: PASSWORD },
      );
    },
  };
}

test("failed state load shows an error with a working retry instead of an endless spinner", async ({ page }) => {
  const account = await freshAccount(page);
  try {
    let failedOnce = false;
    await page.route("**/api/state", async (route) => {
      if (!failedOnce) {
        failedOnce = true;
        await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ ok: false, error: { code: "INTERNAL", message: "boom" } }) });
        return;
      }
      await route.continue();
    });
    await page.goto("/overview");
    await expect(page.getByRole("heading", { name: "Could not open your ledger" })).toBeVisible();
    await expect(page.getByText("Opening your ledger")).toHaveCount(0);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { name: "Welcome back, Hardening King" })).toBeVisible();
  } finally {
    await account.cleanup();
  }
});

test("phone touch targets are at least 44px on nav, filters and Coach prompts", async ({ page }) => {
  const account = await freshAccount(page);
  try {
    const navBoxes = await page
      .locator("nav[aria-label='Main mobile'] a, nav[aria-label='Main mobile'] button")
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
    expect(navBoxes.length).toBeGreaterThan(3);
    for (const h of navBoxes) expect(h).toBeGreaterThanOrEqual(43.5);

    await page.goto("/coach");
    await expect(page.getByRole("heading", { name: "AI Coach" })).toBeVisible();
    const promptBoxes = await page.locator("button.chip").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
    expect(promptBoxes.length).toBeGreaterThan(3);
    for (const h of promptBoxes) expect(h).toBeGreaterThanOrEqual(43.5);

    await page.goto("/achievements");
    await expect(page.getByRole("heading", { name: "Achievements" })).toBeVisible();
    const filterBoxes = await page.locator("button.chip").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
    expect(filterBoxes.length).toBeGreaterThan(3);
    for (const h of filterBoxes) expect(h).toBeGreaterThanOrEqual(43.5);
  } finally {
    await account.cleanup();
  }
});
