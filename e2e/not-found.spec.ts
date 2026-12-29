import { expect, test } from "./fixtures";

// The first part of an address could be a language, so a deeper one is answered elsewhere (src/app/global-not-found.tsx).
for (const path of ["/gibt-es-nicht", "/gibt/es/nicht"]) {
  test(`the unknown page ${path} answers 404 in German, with a way home`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Seite nicht gefunden" })).toBeVisible();
    await expect(page).toHaveTitle("Seite nicht gefunden — Gipfelfenster");
    await page.getByRole("link", { name: "Zurück zu Gipfelfenster" }).click();
    await expect(page).toHaveURL("/");
  });
}
