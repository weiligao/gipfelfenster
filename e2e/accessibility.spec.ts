import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/** Every page gets an axe WCAG 2.2 AA scan and a no-horizontal-scroll check. */
const PAGES = [
  "/",
  "/?activity=snowshoe-tour&grade=WT2&travel-max=6",
  "/?activity=via-ferrata-tour",
  "/privacy",
  "/legal",
  "/berechnungen",
  "/gibt-es-nicht",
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

test("an expanded row with weather and conditions has no WCAG 2.2 AA violations", async ({ page, isMobile }) => {
  // The sample's day after tomorrow has ratings and reasons at every tour.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(new Date());
  const date = new Date(`${today}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 2);
  await page.goto(`/?date=${date.toISOString().slice(0, 10)}&weather=any&conditions=any`);
  await page.getByRole("button", { name: /Details zu .*Maighels.* anzeigen/ }).click();
  if (!isMobile) {
    // With a rating's note open; on phones the row has no rating icons.
    await page.getByRole("button", { name: "Schlecht", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
  }
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("an open variant has no WCAG 2.2 AA violations and doesn't scroll horizontally", async ({ page }) => {
  await page.goto("/?activity=snowshoe-tour&grade=WT3&weather=any&conditions=any");
  await page.getByRole("button", { name: /Details zu .*Von Les Rosalys anzeigen/ }).click();
  await page.getByRole("button", { name: /^Variante/ }).click();
  // The tour's own link and, once it has loaded, the variant's.
  await expect(page.getByRole("link", { name: "Auf Karte anzeigen" })).toHaveCount(2);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("an expanded row with the avalanche danger has no WCAG 2.2 AA violations", async ({ page }) => {
  // The sample's tomorrow, the default date, has an avalanche bulletin.
  await page.goto("/");
  await page.getByRole("button", { name: /Details zu .*Maighels.* anzeigen/ }).click();
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
