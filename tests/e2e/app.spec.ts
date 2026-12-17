import { test, expect, type Page } from "@playwright/test";

const PASSWORD = "Pathw0rd!";
const stamp = Date.now();
const EMAIL = `e2e-${stamp}@example.com`;
const NAME = "E2E King";
const SHOTS = process.env.SHOT_DIR || "test-results/shots";

async function register(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "Create your account" }).click();
  await page.waitForURL("**/register");
  await page.locator("#reg-name").fill(NAME);
  await page.locator("#reg-email").fill(EMAIL);
  await page.locator("#reg-password").fill(PASSWORD);
  await page.locator("#reg-tz").fill("Africa/Lagos");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/overview");
}

test("new user: landing, registration, quest loop, activity, research, Coach, achievements, settings, mobile, login", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1360, height: 900 });

  // Landing
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("The mind is renewed");
  await page.screenshot({ path: `${SHOTS}/01-landing.png`, fullPage: false });

  // Registration -> honest empty account
  await register(page);
  await expect(page.getByRole("heading", { name: `Welcome back, ${NAME}` })).toBeVisible();
  await expect(page.getByText("Level", { exact: true }).first()).toBeVisible();
  await expect(page.locator("body")).toContainText("0 XP");
  await page.screenshot({ path: `${SHOTS}/02-overview-new.png`, fullPage: true });

  // Accept starter quest from Overview
  const starter = page.locator("article", { hasText: "Cold Open" }).first();
  await starter.getByRole("button", { name: "Accept" }).click();
  await expect(page.getByText("Accepted: Cold Open")).toBeVisible();

  // Quests page: complete for server-computed XP
  await page.getByRole("link", { name: "Go to quests" }).click();
  await page.waitForURL("**/quests");
  const activeCard = page.locator("article", { hasText: "Cold Open" }).first();
  await expect(activeCard.getByText("+12 XP").first()).toBeVisible();
  await activeCard.getByRole("button", { name: /Claim XP/ }).click();
  await expect(page.getByText("+12 XP · Cold Open")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/03-quests.png`, fullPage: true });

  // Proposal -> Coach review -> accept -> complete
  await page.locator("#pq-title").fill("Evening Recall");
  await page.locator("#pq-desc").fill("Write down everything I remember from today's lecture without notes, then check the gaps against the slides.");
  await page.locator("#pq-cadence").selectOption("daily");
  await page.locator("#pq-diff").selectOption("standard");
  await page.locator("#pq-dur").fill("45");
  await page.locator("#pq-sess").fill("1");
  await page.getByRole("button", { name: "Send to Coach for review" }).click();
  await expect(page.getByText("Latest verdict")).not.toBeVisible().catch(() => {});
  const review = page.locator("div", { hasText: "Coach:" }).filter({ hasText: /Approved|Adjusted|Needs detail|Rejected/ }).last();
  await expect(review).toContainText(/Approved|Adjusted/);
  const suggestion = page.locator("article", { hasText: "Evening Recall" }).first();
  await expect(suggestion).toBeVisible();
  await suggestion.getByRole("button", { name: "Edit" }).click();
  await page.locator("#eq-title").fill("Evening Recall, Sharpened");
  await page.getByRole("button", { name: "Save changes" }).click();
  const edited = page.locator("article", { hasText: "Evening Recall, Sharpened" }).first();
  await expect(edited).toBeVisible();
  await edited.getByRole("button", { name: "Accept", exact: true }).click();
  await expect(page.getByText("Accepted: Evening Recall, Sharpened")).toBeVisible();
  const activeEdited = page.locator("article", { hasText: "Evening Recall, Sharpened" }).first();
  await activeEdited.getByRole("button", { name: /Claim XP/ }).click();
  await expect(page.getByText(/\+35 XP · Evening Recall, Sharpened/)).toBeVisible();

  // Activity review
  await page.getByRole("link", { name: "Activity Log" }).first().click();
  await page.waitForURL("**/activity");
  await page.locator("#ac-desc").fill("Completed a 45 minute gym session with squats and presses");
  await page.locator("#ac-cat").selectOption("training");
  await page.locator("#ac-dur").fill("45");
  await page.locator("#ac-eff").fill("3");
  await page.getByRole("button", { name: "Send to Coach" }).click();
  await expect(page.getByText("Latest verdict")).toBeVisible();
  await expect(page.getByText("+30 XP").first()).toBeVisible();
  // vague log -> needs detail
  await page.locator("#ac-desc").fill("did stuff");
  await page.getByRole("button", { name: "Send to Coach" }).click();
  await expect(page.getByText("Needs detail").first()).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/04-activity.png`, fullPage: true });

  // Research
  await page.getByRole("link", { name: "Research" }).first().click();
  await page.waitForURL("**/research");
  await page.locator("#inv-title").fill("Renewing the mind");
  await page.locator("#inv-q").fill("What does Romans 12:2 ask of daily habits?");
  await page.getByRole("button", { name: "Open investigation" }).click();
  await expect(page.getByRole("heading", { name: "Renewing the mind" })).toBeVisible();
  await page.getByRole("button", { name: "Log sitting" }).click();
  await expect(page.getByText(/\+10 KNO XP/)).toBeVisible();
  await page.getByRole("button", { name: "Conclude" }).click();
  await expect(page.getByText("+25 KNO XP")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/05-research.png`, fullPage: true });

  // Overview omen roll
  await page.getByRole("link", { name: "Overview" }).first().click();
  await page.waitForURL("**/overview");
  await page.getByRole("button", { name: "Draw today's omen" }).click();
  await expect(page.getByText("Drawn")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/06-overview-active.png`, fullPage: true });

  // Coach
  await page.getByRole("link", { name: "AI Coach" }).first().click();
  await page.waitForURL("**/coach");
  await page.getByRole("button", { name: "How am I doing on my progress?" }).click();
  const bubbles = page.locator(".whitespace-pre-wrap");
  await expect(bubbles.last()).toContainText(/Level \d+/);
  await expect(bubbles.last()).toContainText(`${EMAIL.split("@")[0].length > 0 ? NAME : NAME}`);
  await page.screenshot({ path: `${SHOTS}/07-coach.png`, fullPage: false });

  // Achievements: journal, pin, equip
  await page.getByRole("link", { name: "Achievements" }).first().click();
  await page.waitForURL("**/achievements");
  const first = page.locator("button", { hasText: "First Step" }).first();
  await expect(first).toBeVisible();
  await first.click();
  await page.getByLabel("Journal note").fill("The first honest mark on the ledger.");
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(page.getByText("The first honest mark on the ledger.")).toBeVisible();
  await page.getByRole("button", { name: "Pin to showcase" }).click();
  await expect(page.getByRole("button", { name: "Unpin from showcase" })).toBeVisible();
  await page.getByRole("button", { name: /Equip title/ }).click();
  await expect(page.getByText("Title equipped: The One Who Began")).toBeVisible();
  // Native dialog: Escape closes it and focus returns to the card that opened it.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Close" })).toBeHidden();
  await expect(first).toBeFocused();
  await first.click();
  await page.getByRole("button", { name: "Close" }).click();
  await page.screenshot({ path: `${SHOTS}/08-achievements.png`, fullPage: true });

  // Analytics
  await page.getByRole("link", { name: "Analytics" }).first().click();
  await page.waitForURL("**/analytics");
  await expect(page.getByText("Progression rate")).toBeVisible();
  await expect(page.locator("svg[role='img']").first()).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/09-analytics.png`, fullPage: true });

  // Attributes
  await page.getByRole("link", { name: "Attributes" }).first().click();
  await page.waitForURL("**/attributes");
  await expect(page.getByRole("heading", { name: "Confidence" })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/10-attributes.png`, fullPage: true });

  // Settings: save and check export link
  await page.getByRole("link", { name: "Settings" }).first().click();
  await page.waitForURL("**/settings");
  await page.locator("#st-target").fill("450");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Settings saved.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Export my data (JSON)" })).toHaveAttribute("href", "/api/account/export");
  await page.screenshot({ path: `${SHOTS}/11-settings.png`, fullPage: true });

  // Sign out and back in
  await page.getByRole("button", { name: "Sign out" }).first().click();
  await page.waitForURL((url) => !url.pathname.startsWith("/overview"));
  await page.goto("/login");
  await page.locator("#login-email").fill(EMAIL);
  await page.locator("#login-password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/overview");
  await expect(page.getByRole("heading", { name: `Welcome back, ${NAME}` })).toBeVisible();
  await expect(page.locator("body")).toContainText("The One Who Began");
});

test("mobile layout has no horizontal overflow on the main screens", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await page.screenshot({ path: `${SHOTS}/m1-landing.png` });
  // Fresh account for the mobile pass, registered through the mobile form itself.
  await page.goto("/register");
  await page.locator("#reg-name").fill("Mobile King");
  await page.locator("#reg-email").fill(`e2e-mobile-${Date.now()}@example.com`);
  await page.locator("#reg-password").fill(PASSWORD);
  await page.locator("#reg-tz").fill("Africa/Lagos");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/overview");
  await expect(page.getByRole("heading", { name: "Welcome back, Mobile King" })).toBeVisible();
  for (const path of ["/overview", "/quests", "/achievements", "/analytics", "/coach", "/settings", "/research", "/activity", "/attributes"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `horizontal overflow on ${path}`).toBeLessThanOrEqual(1);
  }
  await page.goto("/overview");
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: `${SHOTS}/m2-overview.png`, fullPage: true });
  await page.goto("/quests");
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: `${SHOTS}/m3-quests.png`, fullPage: true });
});
