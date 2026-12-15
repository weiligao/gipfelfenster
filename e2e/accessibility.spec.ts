import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/** Every page gets an axe WCAG 2.2 AA scan and a no-horizontal-scroll check. */
const PAGES = ["/", "/?activity=snowshoeing&snowshoeGrade=WT2&hoursMax=6", "/privacy", "/legal", "/berechnungen"];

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

test("an expanded row with weather and conditions has no WCAG 2.2 AA violations", async ({ page }) => {
  // The sample's day after tomorrow has ratings and reasons at every tour.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(new Date());
  const date = new Date(`${today}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 2);
  await page.goto(`/?date=${date.toISOString().slice(0, 10)}&weather=any&conditions=any`);
  await page.getByRole("button", { name: /Details zu .*Maighels.* anzeigen/ }).click();
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("an expanded row with the avalanche bulletin open has no WCAG 2.2 AA violations", async ({ page }) => {
  // The sample's tomorrow has an avalanche bulletin.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(new Date());
  const date = new Date(`${today}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  await page.goto(`/?date=${date.toISOString().slice(0, 10)}`);
  await page.getByRole("button", { name: /Details zu .*Maighels.* anzeigen/ }).click();
  await page.locator("[id^=tour-details-] summary").filter({ visible: true }).first().click();
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
