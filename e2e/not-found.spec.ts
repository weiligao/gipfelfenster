import { expect, test } from "@playwright/test";

test("an unknown page answers 404 in German, with a way home", async ({ page }) => {
  const response = await page.goto("/gibt-es-nicht");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Seite nicht gefunden" })).toBeVisible();
  await expect(page).toHaveTitle("Seite nicht gefunden — Gipfelfenster");
  await page.getByRole("link", { name: "Zurück zu Gipfelfenster" }).click();
  await expect(page).toHaveURL("/");
});
