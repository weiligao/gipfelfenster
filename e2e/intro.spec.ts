import { expect, test } from "./fixtures";

test.use({ firstVisit: true });

const INTRO = { name: "Willkommen bei Gipfelfenster" };

test("the first visit opens the intro, and the button opens it again", async ({ page }) => {
  await page.goto("/");
  const intro = page.getByRole("dialog", INTRO);
  await expect(intro).toBeVisible();
  await intro.getByRole("button", { name: "Los geht's" }).click();
  await expect(intro).toBeHidden();
  await page.reload();
  // The page is ready for clicks once the button works, so the intro would have opened by then.
  await page.getByRole("button", { name: "Filter", exact: true }).click();
  await expect(page.locator("#filter-panel")).toBeHidden();
  await expect(intro).toBeHidden();
  await page.getByRole("button", { name: "So funktioniert es" }).click();
  await expect(intro).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(intro).toBeHidden();
});

test("the intro doesn't cover a shared search", async ({ page }) => {
  await page.goto("/?activity=hike");
  await page.getByRole("button", { name: "So funktioniert es" }).click();
  await expect(page.getByRole("dialog", INTRO)).toBeVisible();
  await page.getByRole("button", { name: "Los geht's" }).click();
  await expect(page.getByRole("dialog", INTRO)).toBeHidden();
});
