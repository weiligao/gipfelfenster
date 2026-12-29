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
  for (const path of ["/fr", "/fr/privacy", "/fr/tour/1"]) {
    expect((await page.goto(path))?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Seite nicht gefunden" })).toBeVisible();
  }
});

test("each page is in its address's language and names the others for search engines", async ({ page }) => {
  for (const [path, lang, heading] of [
    ["/berechnungen", "de-CH", "So rechnet Gipfelfenster"],
    ["/en/berechnungen", "en-US", "How Gipfelfenster calculates"],
    ["/mcp", "de-CH", "MCP-Schnittstelle für KI-Assistenten"],
    ["/en/mcp", "en-US", "MCP interface for AI assistants"],
  ] as const) {
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`app${path}$`));
    const german = path.replace("/en", "");
    for (const [language, address] of [
      ["de-CH", german],
      ["en", `/en${german}`],
      ["x-default", german],
    ]) {
      await expect(page.locator(`link[hreflang="${language}"]`)).toHaveAttribute("href", new RegExp(`app${address}$`));
    }
  }
});

test("the menu switches the language and keeps the filters", async ({ page }) => {
  await page.goto("/?activity=snowshoe-tour&weather=any&conditions=any");
  await page.getByText("Sprache: Deutsch").click();
  await page.getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL("/en?activity=snowshoe-tour&weather=any&conditions=any");
  await expect(page.locator("html")).toHaveAttribute("lang", "en-US");
  await expect(page.locator("tbody tr").first()).toBeVisible();

  // Everything on the page stays in the language.
  await page.locator('tbody tr a[href^="/en/tour/"]').first().click();
  await expect(page).toHaveURL(/\/en\/tour\/\d+/);
  await page.getByRole("link", { name: "Back to the tours" }).click();
  await expect(page).toHaveURL(/\/en\?.*activity=snowshoe-tour/);

  await page.getByText("Language: English").click();
  await page.getByRole("link", { name: "Deutsch" }).click();
  await expect(page).toHaveURL(/\/\?.*activity=snowshoe-tour/);
  await expect(page.locator("html")).toHaveAttribute("lang", "de-CH");
});

test("the privacy and legal pages stay German, with a note in the visitor's language", async ({ page }) => {
  for (const [path, title] of [
    ["privacy", "Datenschutzerklärung"],
    ["legal", "Impressum"],
  ] as const) {
    await page.goto(`/en/${path}`);
    await expect(page.getByText("This page is available in German only.")).toBeVisible();
    await expect(page.locator('main [lang="de-CH"]').getByRole("heading", { level: 1, name: title })).toBeVisible();
    await page.goto(`/${path}`);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.getByText("gibt es nur auf Deutsch")).toBeHidden();
  }
});

test.describe("a browser that prefers English", () => {
  test.use({ locale: "en-GB" });

  test("is offered the English page, once", async ({ page }) => {
    await page.goto("/berechnungen#nebel");
    const bar = page.getByRole("region", { name: "Language" });
    await bar.getByRole("link", { name: "Show in English" }).click();
    await expect(page).toHaveURL("/en/berechnungen#nebel");
    await expect(bar).toBeHidden();
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Gipfelfenster" })).toBeVisible();
    await expect(bar).toBeHidden();
  });
});
