import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/** Opens the menu on a German page with filters, once its links have them: React first shows one without, then replaces it. */
async function openMenu(page: Page) {
  const header = page.getByRole("banner");
  await expect(header.locator('a[hreflang="en"][href*="activity="]')).toHaveCount(1);
  await header.getByText("Sprache: Deutsch").click();
}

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
  for (const path of ["/rm", "/rm/privacy", "/rm/tour/1"]) {
    expect((await page.goto(path))?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Seite nicht gefunden" })).toBeVisible();
  }
});

test("each page is in its address's language and names the others for search engines", async ({ page }) => {
  for (const [path, lang, heading] of [
    ["/berechnungen", "de-CH", "So rechnet Gipfelfenster"],
    ["/en/berechnungen", "en-US", "How Gipfelfenster calculates"],
    ["/fr/berechnungen", "fr-CH", "Les calculs de Gipfelfenster"],
    ["/it/berechnungen", "it-CH", "I calcoli di Gipfelfenster"],
    ["/mcp", "de-CH", "MCP-Schnittstelle für KI-Assistenten"],
    ["/en/mcp", "en-US", "MCP interface for AI assistants"],
    ["/fr/mcp", "fr-CH", "Interface MCP pour assistants IA"],
    ["/it/mcp", "it-CH", "Interfaccia MCP per assistenti IA"],
  ] as const) {
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`app${path}$`));
    const german = path.replace(/^\/(en|fr|it)/, "");
    for (const [language, address] of [
      ["de-CH", german],
      ["fr", `/fr${german}`],
      ["it", `/it${german}`],
      ["en", `/en${german}`],
      ["x-default", german],
    ]) {
      await expect(page.locator(`link[hreflang="${language}"]`)).toHaveAttribute("href", new RegExp(`app${address}$`));
    }
  }
});

test("the menu switches the language and keeps the filters", async ({ page }) => {
  await page.goto("/?activity=snowshoe-tour&weather=any&conditions=any");
  await openMenu(page);
  await page.getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL("/en?activity=snowshoe-tour&weather=any&conditions=any");
  await expect(page.locator("html")).toHaveAttribute("lang", "en-US");
  await expect(page.locator("tbody tr").first()).toBeVisible();

  // Everything on the page stays in the language.
  await page.locator('tbody tr a[href^="/en/tour/"]').first().click();
  await expect(page).toHaveURL(/\/en\/tour\/\d+/);
  await page.getByRole("link", { name: "Back to the tours" }).click();
  await expect(page).toHaveURL(/\/en\?.*activity=snowshoe-tour/);

  await page.getByRole("banner").getByText("Language: English").click();
  await page.getByRole("link", { name: "Deutsch" }).click();
  await expect(page).toHaveURL(/\/\?.*activity=snowshoe-tour/);
  await expect(page.locator("html")).toHaveAttribute("lang", "de-CH");
});

for (const [locale, name, menu, back] of [
  ["fr", "Français", "Langue", "Retour aux courses"],
  ["it", "Italiano", "Lingua", "Torna alle gite"],
] as const) {
  test(`everything on the pages in ${name} stays in the language`, async ({ page }) => {
    // Such as React's, when the browser formats a number unlike the server.
    const errors: Error[] = [];
    page.on("pageerror", (error) => errors.push(error));
    await page.goto("/?activity=snowshoe-tour&weather=any&conditions=any");
    await openMenu(page);
    await page.getByRole("link", { name }).click();
    await expect(page).toHaveURL(`/${locale}?activity=snowshoe-tour&weather=any&conditions=any`);
    await expect(page.locator("html")).toHaveAttribute("lang", `${locale}-CH`);
    await page.locator(`tbody tr a[href^="/${locale}/tour/"]`, { hasText: "Crête du Moléson" }).first().click();
    // The links to sources too.
    for (const site of ["https://aws.slf.ch/api/bulletin/document/regional", "https://www.sac-cas.ch"]) {
      await expect(page.locator(`a[href^="${site}/${locale}/"]`).first()).toBeAttached();
    }
    await expect(page.locator(`a[href^="https://www.sbb.ch/${locale}?"]`).first()).toBeAttached();
    await expect(
      page.locator(
        'a[href*="lang=de"], a[href*="sac-cas.ch/de/"], a[href*="schweizmobil.ch/de/"], a[href*="/regional/de/"]',
      ),
    ).toHaveCount(0);
    await page.getByRole("link", { name: back }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}\\?.*activity=snowshoe-tour`));
    await expect(page.getByRole("banner").getByText(`${menu}: ${name}`)).toBeVisible();
    await page.reload();
    await expect(page.locator("tbody tr").first()).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test("a tour's title is in the page's language if its source has one, otherwise marked with its own", async ({
  page,
}) => {
  const search = "activity=snowshoe-tour&weather=any&conditions=any";
  await page.goto(`/fr?${search}&q=rosalys`);
  const french = page.locator("tbody").getByRole("link", { name: "Crête du Moléson: Des Rosalys" });
  await expect(french).toBeVisible();
  await expect(french.locator("[lang]")).toHaveCount(0);
  await french.click();
  await expect(page.getByRole("heading", { level: 1, name: "Crête du Moléson: Des Rosalys" })).toBeVisible();

  await page.goto(`/it?${search}&q=rosalys`);
  const german = page.locator("tbody").getByRole("link", { name: "Crête du Moléson: Von Les Rosalys" });
  await expect(german.locator('[lang="de"]')).toBeVisible();
});

test("the avalanche bulletin's region has its name in the page's language", async ({ page }) => {
  for (const [path, link] of [
    ["/", "Lawinenbulletin Waadtländer Voralpen (PDF)"],
    ["/fr", "Bulletin d'avalanches Préalpes vaudoises (PDF)"],
  ] as const) {
    await page.goto(`${path}?activity=snowshoe-tour&weather=any&conditions=any&q=rosalys`);
    await page
      .locator("tbody")
      .getByRole("link", { name: /Rosalys/ })
      .click();
    await expect(page.getByRole("link", { name: link }).filter({ visible: true }).first()).toBeVisible();
  }
});

test("grades have the letters the SAC uses in the page's language", async ({ page }) => {
  for (const [path, grade, hardest] of [
    ["/", "WS+", "SS"],
    ["/fr", "PD+", "TD"],
    ["/it", "PD+", "MD"],
    ["/en", "PD+", "TD"],
  ] as const) {
    await page.goto(`${path}?q=landvogtehore&weather=any&conditions=any`);
    await expect(page.getByRole("row", { name: /Rügge Tälti/ })).toContainText(grade);
    // On phones the filters are closed.
    await expect(page.locator("form").getByText(hardest, { exact: true }).first()).toBeAttached();
    await page.getByRole("link", { name: /Rügge Tälti/ }).click();
    await expect(
      page.locator("main").getByText(grade, { exact: true }).filter({ visible: true }).first(),
    ).toBeVisible();
  }
});

test("the privacy and legal pages stay German, with a note in the visitor's language", async ({ page }) => {
  for (const [path, title] of [
    ["privacy", "Datenschutzerklärung"],
    ["legal", "Impressum"],
  ] as const) {
    for (const [locale, note] of [
      ["en", "This page is available in German only."],
      ["fr", "Cette page n'existe qu'en allemand."],
      ["it", "Questa pagina esiste solo in tedesco."],
    ] as const) {
      await page.goto(`/${locale}/${path}`);
      await expect(page.getByText(note)).toBeVisible();
      await expect(page.locator('main [lang="de-CH"]').getByRole("heading", { level: 1, name: title })).toBeVisible();
    }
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

// French has the longest sign-in link; at 320 px the links have their own line.
for (const width of [320, 360]) {
  test(`the header links don't overlap the name on a phone ${width} px wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await page.goto("/fr/privacy");
    const header = page.getByRole("banner");
    const signInLink = header.getByRole("link", { name: "Se connecter" });
    await expect(signInLink).toBeVisible();
    const name = await header.getByRole("link", { name: /^Gipfelfenster/ }).boundingBox();
    const signIn = await signInLink.boundingBox();
    if (!name || !signIn) {
      throw new Error("The name or the sign-in link is not visible");
    }
    const isBeside = signIn.x >= name.x + name.width;
    const isBelow = signIn.y >= name.y + name.height;
    expect(isBeside || isBelow).toBe(true);
  });
}
