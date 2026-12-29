import { expect, test } from "./fixtures";

for (const path of ["/gibt-es-nicht", "/gibt/es/nicht"]) {
  test(`the unknown page ${path} answers 404 in German and English, with a way home`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Seite nicht gefunden" })).toBeVisible();
    await expect(page.locator('main [lang="en"]')).toContainText("Page not found.");
    await expect(page).toHaveTitle("Seite nicht gefunden — Gipfelfenster");
    await page.getByRole("link", { name: "Zurück zu Gipfelfenster" }).click();
    await expect(page).toHaveURL("/");
  });
}

for (const path of ["/en/no-such-page", "/en/no/such/page", "/en/tour/999999999"]) {
  test(`the unknown page ${path} answers 404 in English, with a way home`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
    await expect(page).toHaveTitle("Page not found — Gipfelfenster");
    await page.getByRole("link", { name: "Back to Gipfelfenster" }).click();
    await expect(page).toHaveURL("/en");
  });
}
