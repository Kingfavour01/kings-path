import { test, expect, type APIRequestContext, type BrowserContext } from "@playwright/test";

const PASSWORD = "Pathw0rd!";
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

async function freshAccount(request: APIRequestContext, context: BrowserContext, baseURL: string | undefined) {
  const email = `hardening-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
  const forwardedFor = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250) + 1}`;
  const base = baseURL ?? "http://localhost:3100";
  const res = await request.post(`${base}/api/auth/register`, {
    headers: { "x-forwarded-for": forwardedFor },
    data: { email, password: PASSWORD, displayName: "Hardening King", timezone: "Africa/Lagos" },
  });
  expect(res.ok()).toBe(true);
  const header = res.headers()["set-cookie"] ?? "";
  const token = /kp_session=([^;]+)/.exec(header)?.[1];
  expect(token).toBeTruthy();
  await context.addCookies([{ name: "kp_session", value: token as string, url: baseURL ?? "http://localhost:3100" }]);
  return {
    email,
    token: token as string,
    cleanup: async () => {
      await request.post(`${baseURL ?? "http://localhost:3100"}/api/account/delete`, {
        headers: { cookie: `kp_session=${token}` },
        data: { email, password: PASSWORD, confirm: "DELETE" },
      });
    },
  };
}

test("failed state load shows an error with a working retry instead of an endless spinner", async ({ page, context, request, baseURL }) => {
  const account = await freshAccount(request, context, baseURL);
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

test("phone touch targets are at least 44px on nav, filters and Coach prompts", async ({ page, context, request, baseURL }) => {
  const account = await freshAccount(request, context, baseURL);
  try {
    await page.goto("/overview");
    await expect(page.getByRole("heading", { name: "Welcome back, Hardening King" })).toBeVisible();
    const navBoxes = await page.locator("nav[aria-label='Main mobile'] a").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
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
