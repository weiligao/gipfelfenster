import { expect, test } from "./fixtures";

for (const path of ["/gibt-es-nicht", "/gibt/es/nicht"]) {
  test(`the unknown page ${path} answers 404 in every language, with a way home`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Seite nicht gefunden" })).toBeVisible();
    await expect(page.locator('main [lang="fr"]')).toContainText("Page introuvable.");
    await expect(page.locator('main [lang="it"]')).toContainText("Pagina non trovata.");
    await expect(page.locator('main [lang="en"]')).toContainText("Page not found.");
    await expect(page).toHaveTitle("Seite nicht gefunden — Gipfelfenster");
    await page.getByRole("link", { name: "Zurück zu Gipfelfenster" }).click();
    await expect(page).toHaveURL("/");
  });
}

for (const [path, title, back] of [
  ["/en/no-such-page", "Page not found", "Back to Gipfelfenster"],
  ["/en/no/such/page", "Page not found", "Back to Gipfelfenster"],
  ["/en/tour/999999999", "Page not found", "Back to Gipfelfenster"],
  ["/fr/no-such-page", "Page introuvable", "Retour à Gipfelfenster"],
  ["/it/no-such-page", "Pagina non trovata", "Torna a Gipfelfenster"],
] as const) {
  test(`the unknown page ${path} answers 404 in its language, with a way home`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page).toHaveTitle(`${title} — Gipfelfenster`);
    await page.getByRole("link", { name: back }).click();
    await expect(page).toHaveURL(path.slice(0, 3));
  });
}
