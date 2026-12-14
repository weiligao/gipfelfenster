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
