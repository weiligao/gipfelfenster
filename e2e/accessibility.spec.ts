import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures";

/** Every page gets an axe WCAG 2.2 AA scan and a no-horizontal-scroll check. */
const PAGES = [
  "/",
  "/?activity=snowshoe-tour&q=a&grade-min=2&grade-max=2&travel-max=6",
  "/?activity=via-ferrata-tour",
  "/?activity=winter-hike",
  "/privacy",
  "/legal",
  "/berechnungen",
  "/mcp",
  "/gibt-es-nicht",
  "/gibt/es/nicht",
  "/en",
  "/en?activity=snowshoe-tour&weather=any&conditions=any",
  "/en/privacy",
  "/en/legal",
  "/en/berechnungen",
  "/en/mcp",
  "/en/no-such-page",
  "/fr",
  "/fr?activity=snowshoe-tour&weather=any&conditions=any",
  "/fr/privacy",
  "/fr/legal",
  "/fr/berechnungen",
  "/fr/mcp",
  "/fr/no-such-page",
  "/it",
  "/it?activity=snowshoe-tour&weather=any&conditions=any",
  "/it/privacy",
  "/it/legal",
  "/it/berechnungen",
  "/it/mcp",
  "/it/no-such-page",
];

for (const path of PAGES) {
  test.describe(path, () => {
    test("has no WCAG 2.2 AA violations", async ({ page }) => {
      await page.goto(path);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(results.violations).toEqual([]);
    });

    test("does not scroll horizontally", async ({ page }) => {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  });
}

test("the list with a rating's note open has no WCAG 2.2 AA violations", async ({ page, isMobile }) => {
  // The sample's day after tomorrow has ratings and reasons at every tour.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(new Date());
  const date = new Date(`${today}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 2);
  await page.goto(`/?date=${date.toISOString().slice(0, 10)}&activity=ski-tour&weather=any&conditions=any`);
  if (isMobile) {
    // Ratings are in the details of each row.
    for (const button of await page.getByRole("button", { name: /^Angaben zu / }).all()) {
      await button.click();
    }
  }
  await page.getByRole("button", { name: "Schlecht", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("a tour's page with variants has no WCAG 2.2 AA violations and doesn't scroll horizontally", async ({ page }) => {
  await page.goto("/?activity=snowshoe-tour&grade-min=3&grade-max=3&weather=any&conditions=any");
  await page.getByRole("link", { name: /Von Les Rosalys$/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Von Les Rosalys/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Weitere Varianten" })).toBeVisible();
  // After a click the title comes a moment after the page.
  await expect(page).toHaveTitle(/Von Les Rosalys/);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("the page of a signposted route's stage has no WCAG 2.2 AA violations", async ({ page }) => {
  await page.goto("/?activity=hike&weather=any&conditions=any");
  await page.getByRole("link", { name: /^Rheinquelle-Rundweg, Etappe 2/ }).click();
  await page.getByText("Alle 2 Etappen").click();
  await expect(page).toHaveTitle(/Etappe 2/);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("a tour put together from stages has no WCAG 2.2 AA violations", async ({ page }) => {
  await page.goto("/?activity=hike&weather=any&conditions=any");
  await page.getByRole("link", { name: /^Rheinquelle-Rundweg, Etappe 2/ }).click();
  await page.getByRole("link", { name: "Pazolastock-Rheinquelle-Weg davor einfügen" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Deine Tour" })).toBeVisible();
  await expect(page).toHaveTitle(/Deine Tour/);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("a tour's page with a rating's note open has no WCAG 2.2 AA violations", async ({ page }) => {
  // The sample's day after tomorrow has ratings and reasons at every tour.
  const inTwoDays = new Date(Date.now() + 2 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Europe/Zurich" });
  await page.goto(`/?date=${inTwoDays}&activity=ski-tour&weather=any&conditions=any`);
  await page.getByRole("link", { name: /Maighels/ }).click();
  await expect(page).toHaveTitle(/Maighels/);
  const weather = page
    .getByRole("article")
    .locator("dt", { hasText: /^Wetter$/ })
    .locator("+ dd");
  await weather.getByRole("button").first().click();
  await expect(page.getByRole("dialog", { name: "Wetter" })).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

for (const home of ["/", "/en", "/fr", "/it"]) {
  test(`a tour's page with the avalanche danger has no WCAG 2.2 AA violations, from ${home}`, async ({ page }) => {
    // The sample's tomorrow, the default date, has an avalanche bulletin.
    await page.goto(`${home}?activity=ski-tour`);
    await page.getByRole("link", { name: /Maighels/ }).click();
    await expect(page).toHaveTitle(/Maighels/);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(results.violations).toEqual([]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
