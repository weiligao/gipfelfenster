import { expect, test } from "./fixtures";

test("German pages have no language in the address, and /de leads there with the query", async ({ page, request }) => {
  for (const [from, to] of [
    ["/de", "/"],
    ["/de?activity=hike&stops=one&stops=both", "/?activity=hike&stops=one&stops=both"],
    ["/de/berechnungen", "/berechnungen"],
  ] as const) {
    const response = await request.get(from, { maxRedirects: 0 });
    expect(response.status()).toBe(308);
    expect(response.headers().location).toBe(to);
  }
  const response = await page.goto("/de/privacy");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL("/privacy");
  await expect(page.locator("html")).toHaveAttribute("lang", "de-CH");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/privacy$/);
});

test("a language without pages answers 404", async ({ page }) => {
  for (const path of ["/en", "/en/privacy", "/en/tour/1"]) {
    expect((await page.goto(path))?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Seite nicht gefunden" })).toBeVisible();
  }
});
