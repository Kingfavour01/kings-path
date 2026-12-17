import { test, expect, type Page } from "@playwright/test";

const PASSWORD = "Pathw0rd!";

async function registerFresh(page: Page, prefix: string) {
  const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
  await page.goto("/register");
  await page.locator("#reg-name").fill("Polish Pass");
  await page.locator("#reg-email").fill(email);
  await page.locator("#reg-password").fill(PASSWORD);
  await page.locator("#reg-tz").fill("Africa/Lagos");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/overview");
  return email;
}

test("nonce CSP holds on every screen, skip link works, and number fields can be cleared without snapping to 0", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1360, height: 900 });
  await page.addInitScript(() => {
    (window as unknown as { __csp: string[] }).__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => {
      (window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && /content security policy|refused to/i.test(m.text())) errors.push(m.text());
  });

  await registerFresh(page, "polish");
  await expect(page.getByRole("heading", { name: /Welcome back/ })).toBeVisible();

  // Skip link: first Tab reveals it, Enter moves focus to the main landmark.
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  const box = await skip.boundingBox();
  expect(box && box.y >= 0 && box.y < 80).toBe(true);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe("main");

  // Attribute chips print the full name instead of hiding it behind a tooltip.
  await expect(page.locator("span.chip", { hasText: "Knowledge" }).first()).toBeVisible();

  // Walk every screen and confirm no CSP violation or console error fires.
  const screens: [string, string, RegExp][] = [
    ["attributes", "Attributes", /Attributes/],
    ["quests", "Quests", /Quests/],
    ["research", "Research", /Research/],
    ["achievements", "Achievements", /Achievements/],
    ["activity", "Activity Log", /Activity log/i],
    ["analytics", "Analytics", /Analytics/],
    ["coach", "AI Coach", /AI Coach/],
    ["settings", "Settings", /Settings/],
    ["overview", "Overview", /Welcome back/],
  ];
  for (const [path, label, heading] of screens) {
    await page.locator(`aside nav a[href="/${path}"]`).click();
    await expect(page).toHaveURL(new RegExp(`/${path}$`));
    await expect(page.getByRole("heading", { level: 1, name: heading }).first()).toBeVisible();
    await page.waitForTimeout(150);
    const violations = await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp);
    expect(violations, `CSP violations on ${label}`).toEqual([]);
  }

  // Number fields keep an empty string while editing instead of snapping to 0.
  await page.locator('aside nav a[href="/activity"]').click();
  const minutes = page.locator("#ac-dur");
  await minutes.fill("");
  await expect(minutes).toHaveValue("");
  await minutes.fill("40");
  await expect(minutes).toHaveValue("40");
  await page.locator("#ac-desc").fill("Completed a 45 minute gym session with squats and presses");
  await page.locator("#ac-cat").selectOption("training");
  await page.getByRole("button", { name: "Send to Coach" }).click();
  await expect(page.getByText("Latest verdict")).toBeVisible();
  await expect(page.getByText(/40 min/).first()).toBeVisible();

  // Quests proposal fields behave the same way and still submit numbers.
  await page.locator('aside nav a[href="/quests"]').click();
  await page.locator("#pq-dur").fill("");
  await expect(page.locator("#pq-dur")).toHaveValue("");
  await page.locator("#pq-dur").fill("30");
  await page.locator("#pq-sess").fill("");
  await expect(page.locator("#pq-sess")).toHaveValue("");
  await page.locator("#pq-sess").fill("1");
  await page.locator("#pq-title").fill("Evening Recall");
  await page.locator("#pq-desc").fill("Write down everything I remember from today's lecture without notes, then check the gaps against the slides.");
  await page.getByRole("button", { name: "Send to Coach for review" }).click();
  await expect(page.locator("article", { hasText: "Evening Recall" }).first()).toBeVisible();

  // Settings target can be cleared and retyped, then saved.
  await page.locator('aside nav a[href="/settings"]').click();
  await page.locator("#st-target").fill("");
  await expect(page.locator("#st-target")).toHaveValue("");
  await page.locator("#st-target").fill("450");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Settings saved.")).toBeVisible();

  // Heatmap exposes per-day numbers as text, not only hover tooltips.
  await page.locator('aside nav a[href="/analytics"]').click();
  const details = page.locator("details", { hasText: "Daily totals" });
  await expect(details.locator("summary")).toContainText("active days");
  await details.locator("summary").click();
  await expect(details.locator("li")).toHaveCount(84);

  expect(errors, "browser security errors").toEqual([]);
});

test.describe("phone polish", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("passive chips stay compact while footer links, the effort slider and filter chips meet 44px touch targets", async ({ page }) => {
    test.setTimeout(120_000);
    await registerFresh(page, "polish-mobile");
    await expect(page.getByRole("heading", { name: /Welcome back/ })).toBeVisible();

    // Passive chips are labels, not 44px-tall pills.
    const passive = page.locator("main span.chip").first();
    await expect(passive).toBeVisible();
    const chipBox = await passive.boundingBox();
    expect(chipBox && chipBox.height).toBeLessThan(40);

    // Footer links and Sign out are real touch targets on coarse pointers.
    const footerTargets = page.locator("footer a, footer button");
    const count = await footerTargets.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      const b = await footerTargets.nth(i).boundingBox();
      expect(b && b.height, `footer target ${i}`).toBeGreaterThanOrEqual(44);
    }

    // Effort slider hit area is at least 44px tall.
    await page.goto("/activity");
    const slider = page.locator("#ac-eff");
    await expect(slider).toBeVisible();
    const sliderBox = await slider.boundingBox();
    expect(sliderBox && sliderBox.height).toBeGreaterThanOrEqual(44);

    // Achievement filter chips remain 44px touch targets.
    await page.goto("/achievements");
    const filter = page.getByRole("button", { name: "Unlocked", exact: true });
    await expect(filter).toBeVisible();
    const filterBox = await filter.boundingBox();
    expect(filterBox && filterBox.height).toBeGreaterThanOrEqual(44);

    // Still no sideways overflow at 390px.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
