import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { daysAfter, sampleDay } from "./sample-day";

/** A tour's own page. */

const LIST = "/?activity=snowshoe-tour&grade-min=3&grade-max=3&weather=any&conditions=any";
const title = (page: Page) => page.getByRole("heading", { level: 1 });

test("opens from the list, switches to a variant and goes back to the row", async ({ page }) => {
  await page.goto(LIST);
  await page.getByRole("link", { name: /Von Les Rosalys$/ }).click();
  await expect(page).toHaveURL(/\/tour\/\d+$/);
  await expect(title(page)).toHaveText(/Von Les Rosalys/);
  await expect(page.getByRole("heading", { name: "Wegpunkte" })).toBeVisible();
  const canvas = await page.locator("canvas").elementHandle();

  const variants = page.getByRole("table").filter({ hasText: "Aufstieg" });
  // Only the others, with the day's ratings, whose reasons open as in the list.
  await expect(variants.getByRole("link", { name: /Von Les Rosalys/ })).toHaveCount(0);
  const other = variants.getByRole("row").filter({ hasText: /Variante/ });
  // After the star.
  await other.getByRole("button").nth(1).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await variants.getByRole("link", { name: /^Variante/ }).click();
  await expect(title(page)).toHaveText(/Variante/);
  await expect(variants.getByRole("link", { name: /Von Les Rosalys/ })).toBeVisible();
  await expect(variants.getByRole("link", { name: /^Variante/ })).toHaveCount(0);
  // The same map, not a new one.
  expect(await canvas.evaluate((element) => element.isConnected)).toBe(true);

  await page.getByRole("link", { name: "Zurück zu den Touren" }).click();
  await expect(page).toHaveURL(/grade-min=3&grade-max=3.*#tour-\d+$/);
  await expect(page.getByRole("link", { name: /Von Les Rosalys$/ })).toBeInViewport();
});

test("shows the times and the length the source states", async ({ page }) => {
  await page.goto(LIST);
  // Only on the tour's page.
  await expect(page.getByText("(3:30 h)")).toHaveCount(0);
  await page.getByRole("link", { name: /Von Les Rosalys$/ }).click();
  const terms = page.locator("dl").first().getByRole("term");
  const value = (label: string) =>
    page
      .locator("dl > div")
      .filter({ has: page.getByText(label, { exact: true }) })
      .getByRole("definition");
  await expect(value("Aufstieg")).toHaveText("810 m (3:30 h)");
  await expect(value("Abstieg")).toHaveText("810 m (2:30 h)");
  await expect(page.getByText("Gehzeit", { exact: true })).toHaveCount(0);

  await page.goto("/?activity=hike&weather=any&conditions=any");
  await page.getByRole("link", { name: "Pazolastock-Rheinquelle-Weg", exact: true }).click();
  await expect(value("Distanz")).toHaveText("10 km");
  await expect(value("Gehzeit")).toHaveText("4:25 h je Richtung");
  await expect(terms.last()).toHaveText("Verhältnisse");
});

test("shows how much of a ride is on which surface", async ({ page }) => {
  const surface = page.locator("section").filter({ has: page.getByRole("heading", { name: "Belag" }) });
  await page.goto("/?activity=mountain-bike-tour&weather=any&conditions=any");
  await page.getByRole("link", { name: "Furka Bike", exact: true }).click();
  await expect(surface.getByRole("listitem")).toHaveText([
    "Hartbelag 34 % (10.2 km)",
    "Naturbelag 39 % (11.9 km)",
    "Singletrail 27 % (8.2 km)",
  ]);
  // Another source's tour has none.
  await page.goto(LIST);
  await page.getByRole("link", { name: /Von Les Rosalys$/ }).click();
  await expect(page.getByRole("heading", { name: "Wegpunkte" })).toBeVisible();
  await expect(surface).toHaveCount(0);
});

test("says from where an ascent is counted, in the list and on the tour's page", async ({ page, isMobile }) => {
  const name = "Les Diablerets: Passage par le lac Retaud";
  const from = "Vermutlich ab 1'550 m gezählt, nicht ab Les Diablerets (1'155 m).";
  const ascent = page.getByRole("dialog", { name: "Aufstieg" });
  const descent = page.getByRole("dialog", { name: "Abstieg" });
  await page.goto("/?activity=snowshoe-tour&connection=any&weather=any&conditions=any");
  if (isMobile) {
    await page.getByRole("button", { name: `Angaben zu ${name} anzeigen` }).click();
  }
  // By keyboard, as with a rating's note; the descent has one too.
  const value = page.getByRole("button", { name: "175 m" }).first();
  await value.focus();
  await page.keyboard.press("Enter");
  await expect(ascent).toContainText(from);
  await page.keyboard.press("Escape");
  await expect(ascent).toBeHidden();
  await expect(value).toBeFocused();

  await page.getByRole("link", { name }).click();
  await expect(title(page)).toHaveText(name);
  await page.getByRole("button", { name: "175 m" }).last().click();
  await expect(descent).toContainText("Vermutlich bis 1'550 m gezählt");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "175 m" }).first().click();
  await expect(ascent).toContainText(from);
  // After a click the title comes a moment after the page; axe needs it, here and below.
  await expect(page).toHaveTitle(/Passage par le lac Retaud/);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations).toEqual([]);
});

/** The tours a section of a tour's page lists. */
const listed = (page: Page, heading: string) =>
  page
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: heading, exact: true }) })
    .getByRole("row")
    .getByRole("link");

test("lists the previous and the next stages, and leads to them", async ({ page }) => {
  await page.goto("/?activity=hike&weather=any&conditions=any");
  await page.getByRole("link", { name: /^Rheinquelle-Rundweg, Etappe 2/ }).click();
  await expect(title(page)).toHaveText(/Etappe 2: Andermatt – Andermatt/);
  // On the map too: dotted lines and numbers, which the legend explains.
  const map = page.locator("main > div").filter({ has: page.locator("canvas") });
  const stages = map.getByRole("checkbox", { name: "Vorherige Etappen" });
  const numbers = map.locator(".maplibregl-marker .border-dotted");
  await expect(numbers.first()).toBeVisible();
  // Switched off there and on again.
  await stages.uncheck();
  await expect(numbers).toHaveCount(0);
  await stages.check();
  await expect(numbers.first()).toBeVisible();
  // The first stage is listed under the other route it belongs to.
  await listed(page, "Vorherige Etappen").filter({ hasText: "Pazolastock-Rheinquelle-Weg" }).first().click();
  await expect(title(page)).toHaveText(/Pazolastock/);
  await expect(listed(page, "Nächste Etappen").filter({ hasText: "Rheinquelle-Rundweg, Etappe 2" })).toBeVisible();
  // The page of a tour put together is gone.
  expect((await page.goto("/tour/combined?stages=1-2"))?.status()).toBe(404);
});

test("opens from the map's card, and Back opens the map with the tour chosen", async ({ page }) => {
  await page.goto("/?activity=mountain-bike-tour&weather=any&conditions=any&view=map");
  await page.getByRole("button", { name: /Bewertung:/ }).click();
  const card = page.getByRole("region", { name: "Gewählte Tour" });
  await card.getByRole("link", { name: /^Alle Angaben/ }).click();
  await expect(title(page)).toHaveText(/Furka Bike/);
  await page.goBack();
  await expect(page).toHaveURL(/view=map&tour=\d+$/);
  await expect(card.getByRole("link", { name: "Furka Bike", exact: true })).toBeVisible();
});

test("shows another day and station, and shares a link to both", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "only Chromium lets a test read the clipboard");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(LIST);
  await page.getByRole("link", { name: /Von Les Rosalys$/ }).click();
  await expect(page).toHaveURL(/\/tour\/\d+$/);
  await page.goto(`${page.url()}?from=8509000`);
  const day = page.getByRole("combobox", { name: "Datum" });
  const today = await day.locator("option").first().getAttribute("value");
  await day.selectOption(today);
  await expect(page).toHaveURL(new RegExp(`date=${today}&from=8509000$`));
  const station = page.getByRole("combobox", { name: "Haltestelle, ab der du reist" });
  await station.fill("Andermatt");
  await expect(page).toHaveURL(new RegExp(`date=${today}&from=8501003$`));
  await expect(station).toHaveValue("Andermatt");
  // The device's own dialog, which a test can't see.
  const dialogEndsWith = (error: string) =>
    page.evaluate((name) => {
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: (data: ShareData) => {
          document.documentElement.dataset.shared = JSON.stringify(data);
          return Promise.reject(new DOMException("", name));
        },
      });
    }, error);
  const copied = page.getByText("Link kopiert", { exact: true });
  await dialogEndsWith("AbortError");
  const share = page.getByRole("button", { name: "Teilen", exact: true });
  await share.click();
  const title = await page.getByRole("heading", { level: 1 }).textContent();
  await expect(page.locator("html")).toHaveAttribute("data-shared", JSON.stringify({ title, url: page.url() }));
  // Closed by the visitor: nothing else happens.
  await expect(copied).toBeHidden();
  // Refused by the browser: the link is copied.
  await dialogEndsWith("NotAllowedError");
  await share.click();
  await expect(copied).toBeVisible();
  await expect(copied).toBeHidden();
  // So it is in a browser without one.
  await page.evaluate(() => {
    Reflect.deleteProperty(navigator, "share");
    Reflect.deleteProperty(Navigator.prototype, "share");
  });
  await share.click();
  await expect(copied).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());
  // Back to the default station, which isn't in the URL; the sample's stops don't include it.
  await page.route("**/api/stops?q=*", (route) => route.fulfill({ json: [{ id: "8503000", name: "Zürich HB" }] }));
  await station.fill("Zürich HB");
  await expect(page).toHaveURL(new RegExp(`date=${today}$`));
});

test("has sharing and the GPX file at the top right, and the fields in line", async ({ page, isMobile }) => {
  await page.goto(LIST);
  await page.getByRole("link", { name: /Von Les Rosalys$/ }).click();
  await expect(page).toHaveURL(/\/tour\/\d+$/);
  const box = async (locator: Locator) => {
    const found = await locator.boundingBox();
    if (!found) {
      throw new Error("Not on the page");
    }
    return { ...found, right: found.x + found.width, middle: found.y + found.height / 2 };
  };
  const share = await box(page.getByRole("button", { name: "Teilen", exact: true }));
  const gpx = await box(page.getByRole("link", { name: "GPX herunterladen" }));
  const back = await box(page.getByRole("link", { name: "Zurück zu den Touren" }));
  const heading = await box(title(page));
  const card = await box(page.getByRole("article"));
  const day = await box(page.getByRole("combobox", { name: "Datum" }));
  const station = await box(page.getByRole("combobox", { name: "Haltestelle, ab der du reist" }));
  expect(gpx.x - share.right).toBeCloseTo(8, 0);
  expect([gpx.width, gpx.height]).toEqual([share.width, share.height]);
  expect(card.right - gpx.right).toBeLessThanOrEqual(26);
  if (isMobile) {
    expect(Math.abs(share.middle - back.middle)).toBeLessThan(2);
    expect(Math.min(share.width, share.height)).toBeGreaterThanOrEqual(44);
    expect(station.x).toBeCloseTo(day.x, 0);
    expect(station.right).toBeCloseTo(day.right, 0);
  } else {
    expect(share.y).toBeLessThan(heading.y + heading.height);
    expect(share.x).toBeGreaterThan(heading.right);
    expect(day.middle).toBeCloseTo(station.middle, 0);
  }
});

test("has the reports above the variants, and the waypoints last", async ({ page }) => {
  await page.goto(LIST);
  await page.getByRole("link", { name: /Von Les Rosalys$/ }).click();
  await expect(title(page)).toHaveText(/Von Les Rosalys/);
  const headings = page.getByRole("article").getByRole("heading", { level: 2 });
  expect((await headings.allTextContents()).slice(-4)).toEqual([
    "Tourenbeschreibungen",
    "Tourenberichte",
    "Weitere Varianten",
    "Wegpunkte",
  ]);
});

test("offers the days of the forecast, and has the waypoints alone on a later one a link asks for", async ({
  page,
}) => {
  await page.goto(LIST);
  await page.getByRole("link", { name: /Von Les Rosalys$/ }).click();
  await expect(title(page)).toHaveText(/Von Les Rosalys/);
  const article = page.getByRole("article");
  await expect(article.getByRole("table").filter({ hasText: "Vormittag" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Datum" }).getByRole("option")).toHaveCount(5);
  await page.goto(`${new URL(page.url()).pathname}?date=${daysAfter(await sampleDay(), 12)}`);
  await expect(article.getByRole("heading", { name: "Wegpunkte" })).toBeVisible();
  await expect(article.getByRole("table").filter({ hasText: "Vormittag" })).toHaveCount(0);
  await expect(article.getByRole("button", { name: /^Hinfahrt/ })).toHaveCount(0);
  // They need neither a forecast nor a timetable.
  for (const name of ["Sonnenaufgang", "Sonnenuntergang"]) {
    await expect(article.getByRole("paragraph").filter({ has: page.getByRole("img", { name }) })).toBeVisible();
  }
});

test("has the way home from a stop on the way", async ({ page }) => {
  await page.goto("/?activity=hike&q=Niremont&weather=any&conditions=any");
  await page
    .getByRole("link", { name: /Niremont: en traversée/ })
    .first()
    .click();
  await expect(title(page)).toHaveText(/Niremont/);
  // The first of the two ways home, above the one from the tour's end.
  await page
    .getByRole("article")
    .getByRole("button", { name: /^Rückfahrt \d\d:\d\d–/ })
    .first()
    .click();
  const note = page.getByRole("dialog", { name: "Kürzeste Rückfahrt" });
  await expect(note).toContainText("Niremont");
  await expect(note.getByRole("link", { name: /sbb\.ch/ })).toBeVisible();
  await expect(page).toHaveTitle(/Niremont/);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations).toEqual([]);
});

test("has the tour's type above its title", async ({ page }) => {
  await page.goto(LIST);
  await page.getByRole("link", { name: /Von Les Rosalys$/ }).click();
  await expect(title(page)).toBeVisible();
  const type = page.getByRole("article").getByText("Schneeschuhtour", { exact: true });
  await expect(type).toBeVisible();
  const [above, heading] = [await type.boundingBox(), await title(page).boundingBox()];
  expect((above?.y ?? Infinity) + (above?.height ?? 0)).toBeLessThanOrEqual(heading?.y ?? 0);
});

test("shows the disclaimer before the tour's ratings", async ({ page }) => {
  await page.goto("/?activity=ski-tour");
  await page.getByRole("link", { name: /Rügge Tälti/ }).click();
  const details = page.getByRole("article");
  await expect(details).toBeVisible();
  const [disclaimer, article] = await Promise.all([
    page.getByRole("complementary", { name: "Hinweis" }).boundingBox(),
    details.boundingBox(),
  ]);
  expect(disclaimer?.y).toBeLessThan(article?.y ?? 0);
});

test("keeps the tour's page out of search engines, and has none for an unknown tour", async ({ page }) => {
  await page.goto(LIST);
  const path = await page.getByRole("link", { name: /Von Les Rosalys$/ }).getAttribute("href");
  await page.goto(path ?? "");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  for (const unknown of ["/tour/2147483647", "/tour/99999999999", "/tour/abc"]) {
    expect((await page.goto(unknown))?.status()).toBe(404);
  }
});

test("links the way to a climb's crag", async ({ page }) => {
  await page.goto("/?activity=climbing&connection=any&weather=any&conditions=any");
  await page.getByRole("link", { name: /nid de blaireaux$/ }).click();
  await expect(title(page)).toHaveText(/Vol au-dessus/);
  await expect(page.getByRole("heading", { name: "Zustieg" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Camptocamp Zustieg/ })).toHaveAttribute(
    "href",
    "https://www.camptocamp.org/routes/900902/fr",
  );
});

test("links the website of a lift we have no travel times to", async ({ page }) => {
  await page.goto("/?activity=snowshoe-tour&connection=any&weather=any&conditions=any");
  await page.getByRole("link", { name: /Passage par le lac Retaud$/ }).click();
  await expect(page).toHaveURL(/\/tour\/\d+$/);
  // Its stop is in the official list, but not in the timetable.
  const reason = page.getByText("Haltestelle Les Diablerets, Isenau: keine Fahrplandaten").filter({ visible: true });
  await expect(reason).toHaveCount(1);
  await expect(reason).not.toContainText("Betrieb selbst prüfen");
  // At the top the travel time has the list's gray icon, whose note says so too.
  const travel = page
    .getByRole("article")
    .locator("dl > div")
    .filter({ hasText: /^Reisezeit/ });
  await travel.getByRole("button", { name: "Keine Angabe" }).click();
  await expect(page.getByRole("dialog", { name: "Reisezeit" })).toContainText("Betrieb selbst prüfen");
  await expect(reason).toHaveCount(2);
  await expect(page.getByRole("link", { name: /^Website Les Diablerets, Isenau/ })).toHaveAttribute(
    "href",
    "https://www.villars-diablerets.ch/",
  );
});

test("links a hut on the way to its website, or to the SAC's page", async ({ page }) => {
  await page.goto("/?activity=hike&weather=any&conditions=any");
  await page.getByRole("link", { name: /^Pazolastock-Rheinquelle-Weg/ }).click();
  await expect(page.getByRole("link", { name: /^Website Badushütte/ })).toHaveAttribute(
    "href",
    "https://www.badushuette.ch/",
  );

  await page.goto("/?activity=ski-tour&weather=any&conditions=any");
  await page.getByRole("link", { name: /Von Goretzmettlen/ }).click();
  await expect(page.getByRole("link", { name: /^SAC-Hüttenseite Sewenhütte/ })).toHaveAttribute(
    "href",
    /^https:\/\/www\.sac-cas\.ch\//,
  );
});

test("has the route as a GPX file, and says so when its source has none", async ({ page }) => {
  await page.goto("/?activity=hike&weather=any&conditions=any");
  await page.getByRole("link", { name: /^Rheinquelle-Rundweg, Etappe 2/ }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "GPX herunterladen" }).click();
  expect((await download).suggestedFilename()).toMatch(/^rheinquelle-rundweg-etappe-2.*\.gpx$/);

  await page.goto("/?activity=ski-tour");
  await page.getByRole("link", { name: /Rügge Tälti/ }).click();
  // Said once, on the map.
  await expect(page.getByText(/^Route fehlt bei Camptocamp: /)).toBeVisible();
  await expect(page.getByRole("link", { name: "GPX herunterladen" })).toHaveCount(0);
});

/** The firing notices on a tour's page. */
const firingOf = (page: Page) =>
  page.locator("section").filter({ has: page.getByRole("heading", { name: "Militärisches Schiessen", exact: true }) });

/** The closures on a tour's page. */
const closuresOf = (page: Page) =>
  page.locator("section").filter({ has: page.getByRole("heading", { level: 2, name: "Sperrungen" }) });

test("has a tour's closure in the list's note and, with the same text, on its page", async ({ page }) => {
  await page.goto("/?activity=hike&weather=any&conditions=any&q=pazolastock");
  await page.getByRole("button", { name: "Sperrungen" }).click();
  const note = page.getByRole("dialog", { name: "Sperrungen" });
  await note.getByRole("button", { name: "Schliessen" }).waitFor();
  const inNote = note.locator("div > div").first();
  await expect(inNote).toContainText("Oberalppass – Badushütte: bis auf Weiteres. Mit Umleitung.");
  await expect(inNote).toContainText(/Auf der Route von Kilometer [\d.]+ bis [\d.]+/);
  await expect(inNote.getByRole("link", { name: /^Sperrung auf map\.geo\.admin\.ch/ })).toBeVisible();
  const text = await inNote.innerText();
  await page.getByRole("link", { name: /^Pazolastock/ }).click();
  const closure = closuresOf(page).getByRole("listitem");
  await expect(closure.getByRole("heading", { level: 3 })).toHaveText(/^Oberalppass/);
  expect((await closure.innerText()).replace(/\s+/g, " ").trim()).toBe(text.replace(/\s+/g, " ").trim());
  await expect(closuresOf(page)).toContainText(/Stand [^,]+, \d{2}:\d{2}\.$/);
  await expect(page).toHaveTitle(/Pazolastock/);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations).toEqual([]);
});

test("has a notice's icon level with the last line of the title", async ({ page }) => {
  await page.goto("/?activity=hike&weather=any&conditions=any");
  await expect(page.getByRole("button", { name: "Sperrungen" })).toBeVisible();
  // One title fits on a line, the other wraps on phones.
  const offsets = await page.locator('td button[aria-controls^="notices-"]').evaluateAll((buttons) =>
    buttons.map((button) => {
      const middle = (box?: DOMRect) => (box ? box.y + box.height / 2 : NaN);
      const title = document.createRange();
      title.selectNodeContents(button.closest("td")?.querySelector('a[href*="/tour/"]') ?? button);
      return Math.abs(
        middle(button.querySelector("svg")?.getBoundingClientRect()) - middle([...title.getClientRects()].at(-1)),
      );
    }),
  );
  expect(offsets.length).toBeGreaterThan(1);
  expect(offsets.filter((offset) => !(offset <= 1))).toEqual([]);
});

test("says when no closure is reported, and nothing about them for a snowshoe tour", async ({ page }) => {
  await page.goto("/?activity=mountain-bike-tour&weather=any&conditions=any");
  await page.getByRole("link", { name: /^Furka Bike/ }).click();
  await expect(closuresOf(page)).toContainText("Keine Sperrung gemeldet. Die Meldungen können unvollständig sein.");
  await page.goto(LIST);
  await page.getByRole("link", { name: /Von Les Rosalys$/ }).click();
  await expect(title(page)).toHaveText(/Von Les Rosalys/);
  await expect(closuresOf(page)).toHaveCount(0);
});

test("grades a cycling tour by fitness and names what the timetable says about bikes", async ({ page }) => {
  await page.goto("/?activity=cycling-tour&weather=any&conditions=any&connection=any&closed=any");
  await page.getByRole("link", { name: /^Lungererseerundfahrt/ }).click();
  await expect(title(page)).toHaveText(/Lungererseerundfahrt/);
  await expect(page.getByText(/^Nur Verbindungen, die Velos mitnehmen/)).toBeVisible();
  const notes = page.getByText(/^Velo: /).filter({ visible: true });
  await expect(notes).toHaveText([
    "Velo: Reservation kann nötig sein, Mitnahme teils nicht angegeben, teils nur bei freiem Platz",
    "Velo: Mitnahme teils nicht angegeben",
  ]);
  await expect(page.getByRole("link", { name: /^sbb\.ch/ }).last()).toHaveAttribute("href", /reisen-mit-velos/);
  await expect(closuresOf(page)).toContainText("Hangrutsch");
  await expect(closuresOf(page)).toContainText("Sperrungen im Ausland sind nicht erfasst. Stand ");
  await expect(page).toHaveTitle(/Lungererseerundfahrt/);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations).toEqual([]);
  await page.goto(LIST);
  await page.getByRole("link", { name: /Von Les Rosalys$/ }).click();
  await expect(title(page)).toHaveText(/Von Les Rosalys/);
  await expect(page.getByText(/prüft Gipfelfenster nicht/)).toHaveCount(0);
});

test("marks a tour with firing in the list, and has its times and notice on its page", async ({ page }) => {
  const name = "Militärisches Schiessen";
  await page.goto("/?activity=mountain-bike-tour&weather=any&conditions=any");
  await page.getByRole("button", { name }).click();
  const note = page.getByRole("dialog", { name });
  await expect(note).toContainText("Schiessplatz Furka, Zielgebiet Nord: 08:00–12:00, 13:00–17:00 Uhr");
  await expect(note).toContainText(/Auf der Route .*von Kilometer [\d.]+ bis [\d.]+/);
  await expect(note.getByRole("link", { name: /^Schiessanzeige \(PDF\): Furka/ })).toBeVisible();
  await page.getByRole("link", { name: /^Furka Bike/ }).click();
  const firing = firingOf(page);
  await expect(firing.getByRole("heading", { level: 3 }).first()).toHaveText(/^Schiessplatz Furka, Zielgebiet Nord/);
  await expect(firing.getByRole("link", { name: /^Schiessanzeige \(PDF\): Furka/ })).toBeVisible();
  await expect(page).toHaveTitle(/Furka Bike/);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations).toEqual([]);
});

test("has nothing about firing for a tour without a line whose waypoints lie in no danger zone", async ({ page }) => {
  await page.goto("/?activity=snowshoe-tour&weather=any&conditions=any&connection=any");
  await page.getByRole("link", { name: /^Fürflue/ }).click();
  await expect(title(page)).toHaveText(/^Fürflue/);
  // The section below it, so the page is complete.
  await expect(page.getByRole("heading", { level: 2, name: "Tourenberichte" })).toBeVisible();
  await expect(firingOf(page)).toHaveCount(0);
});

test("says on other days that no firing is announced, or that the notices aren't out yet", async ({ page }) => {
  await page.goto("/?activity=mountain-bike-tour&weather=any&conditions=any");
  await page.getByRole("link", { name: /^Furka Bike/ }).click();
  const firing = firingOf(page);
  await expect(firing).toBeVisible();
  await page.getByLabel("Datum").selectOption({ index: 4 });
  await expect(firing).toContainText("kein Schiessen angekündigt");
  // Past the days on offer, by a link.
  await page.goto(`${new URL(page.url()).pathname}?date=${daysAfter(await sampleDay(), 12)}`);
  await expect(firing).toContainText("noch nicht publiziert");
});

/** The wildlife zones on a tour's page. */
const wildlifeOf = (page: Page) =>
  page.locator("section").filter({ has: page.getByRole("heading", { level: 2, name: "Wildruhezonen" }) });

test("has the wildlife zones in season with their rule, and those out of season in one line", async ({ page }) => {
  await page.goto(LIST);
  await expect(page.getByRole("link", { name: /Von Les Rosalys$/ })).toBeVisible();
  // No sign in the list.
  await expect(page.getByRole("button", { name: /Wildruhezone/ })).toHaveCount(0);
  await page.getByRole("link", { name: /Von Les Rosalys$/ }).click();
  const wildlife = wildlifeOf(page);
  const zones = wildlife.getByRole("listitem");
  await expect(zones).toHaveCount(1);
  await expect(zones.getByRole("heading", { level: 3 })).toHaveText("Eidg. Jagdbanngebiet Moléson (Nr. 2.00)");
  await expect(zones).toContainText("Rechtsverbindlich: Zutrittsverbot abseits der eingezeichneten Wege");
  await expect(zones).toContainText(/Auf der Route von Kilometer [\d.]+ bis [\d.]+/);
  await expect(wildlife).toContainText(/ausserhalb der Schutzzeit: Les Rosalys \(Nr\. 1\.0\) \(\d/);
  await expect(wildlife.getByRole("link", { name: /eingezeichneten Wegen .* map\.geo\.admin\.ch/ })).toBeVisible();
  await expect(wildlife).toContainText("Nicht enthalten sind die Wildruhezonen der Kantone AG,");
  await expect(page).toHaveTitle(/Von Les Rosalys/);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations).toEqual([]);

  // Its season starts three days after today.
  await page.getByLabel("Datum").selectOption({ index: 4 });
  await expect(zones).toHaveCount(2);
  await expect(zones.first()).toContainText("Empfohlen: ");
  await expect(wildlife).not.toContainText("ausserhalb der Schutzzeit");
});

test("checks the waypoints of a tour without a line for wildlife zones", async ({ page }) => {
  await page.goto("/?activity=ski-tour&weather=any&conditions=any");
  await page.getByRole("link", { name: /Rügge Tälti/ }).click();
  const wildlife = wildlifeOf(page);
  await expect(wildlife.getByRole("listitem")).toContainText("Schutzzeit: 16.12. bis Ende Skisaison.");
  await expect(wildlife.getByRole("listitem")).toContainText("Beim Wegpunkt Landvogtehore");
  await expect(wildlife).toContainText("Geprüft sind nur die Wegpunkte");
});

test("has nothing about wildlife zones on a snow tour through none, nor on a hike", async ({ page }) => {
  await page.goto("/?activity=snowshoe-tour&weather=any&conditions=any&connection=any");
  await page.getByRole("link", { name: /^Fürflue/ }).click();
  await expect(title(page)).toHaveText(/^Fürflue/);
  // The section below it, so the page is complete.
  await expect(page.getByRole("heading", { level: 2, name: "Tourenberichte" })).toBeVisible();
  await expect(wildlifeOf(page)).toHaveCount(0);

  await page.goto("/?activity=hike&weather=any&conditions=any");
  await page.getByRole("link", { name: "Pazolastock-Rheinquelle-Weg", exact: true }).click();
  await expect(title(page)).toHaveText(/Pazolastock/);
  await expect(page.getByRole("heading", { level: 2, name: "Tourenberichte" })).toBeVisible();
  await expect(wildlifeOf(page)).toHaveCount(0);
});
