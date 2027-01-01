import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { daysAfter } from "./sample-day";

// The sample tours (npm run e2e:db): 4 ski tours (ascent 1250, 1100, 900 and 600 m,
// one without a grade, one traverse), 4 snowshoe tours (WT1, WT2, and two routes with WT3- to one target, from swisstopo and the SAC), a signposted snowshoe trail without a stop (WT1), a signposted winter hiking trail and 22 hikes (one,
// 19 copies of it and two of Wanderland, so they fill two pages), with hourly
// connections from Zürich HB for 5 days from today. Travel there and back: Goretzmettlen
// 220 minutes, the Oberalp traverse 270, Rügge Tälti 300, Uf der Flue 500.

/** The count in the results header: "3 von 4 Touren angezeigt", "3 / 4 Touren" on phones. */
const count = (page: Page, shown: number, total = 4) =>
  expect(
    page
      .getByText(`${shown} von ${total} Touren angezeigt`, { exact: true })
      .or(page.getByText(`${shown} / ${total} Touren`, { exact: true }))
      .filter({ visible: true })
      .first(),
  ).toBeVisible();

/** Opens "Erweiterte Filter". */
const advanced = (page: Page) => page.getByRole("button", { name: "Erweiterte Filter" }).click();

/** The tours' titles: each leads to its tour's page. */
const tourTitles = (page: Page) => page.locator('tbody tr a[href^="/tour/"]');
const titles = (page: Page) => tourTitles(page).allTextContents();

/** Phones: a button in a tour's row opens its values, in a row of their own. */
async function openRow(page: Page, row: Locator): Promise<Locator> {
  const button = row.getByRole("button", { name: /^Angaben zu .+ anzeigen$/ });
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  return page.locator(`[id="${await button.getAttribute("aria-controls")}"]`);
}

/** From the list to a tour's page. */
async function openTour(page: Page, name: RegExp) {
  await tourTitles(page).filter({ hasText: name }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

test("home page shows the name and the safety note", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Gipfelfenster" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Hinweis" })).toContainText(
    "Sie sagen nicht, ob eine Tour sicher ist",
  );
});

// A test each: a visit remembers its filters for the next one.
for (const [season, date, name] of [
  ["winter", "2099-01-01", "Skitour"],
  ["summer", "2099-07-01", "Wandern"],
] as const) {
  test(`starts with ${name} in ${season}`, async ({ page }) => {
    await page.goto(`/?date=${date}`);
    await expect(page.getByRole("radio", { name, exact: true })).toBeChecked();
  });
}

test("lists each tour's values, on phones behind a button", async ({ page, isMobile }) => {
  await page.goto("/?activity=ski-tour");
  await count(page, 4);
  const title = page.getByRole("row", { name: /Rügge Tälti/ });
  // The title leads to the tour's page, which links the source.
  await expect(title.getByRole("link")).toHaveCount(1);
  await expect(title).not.toContainText("Camptocamp");
  const row = isMobile ? await openRow(page, title) : title;
  expect(await row.innerText()).not.toContain("Gruebe");
  await expect(row).not.toContainText("Rundtour");
  for (const value of ["WS+", "5:00 h"]) {
    await expect(row.getByText(value, { exact: true }).filter({ visible: true })).toHaveCount(1);
  }
  await expect(row.getByRole("button", { name: "Gut" })).toHaveCount(2);
  await expect(page.getByRole("columnheader", { name: /^(Art|Dauer)$/ })).toHaveCount(0);
});

test("sorts by travel time by default, and by any column either way", async ({ page, isMobile }) => {
  await page.goto("/?activity=ski-tour");
  await expect(page.getByRole("combobox", { name: "Datum" })).toHaveValue(/\d{4}-\d{2}-\d{2}/);
  expect((await titles(page))[0]).toContain("Goretzmettlen");
  expect((await titles(page)).at(-1)).toContain("Uf der Flue");
  // Whether the titles shown are in name order, once the new list has arrived.
  const inNameOrder = (reverse: boolean) => async () => {
    const shown = await titles(page);
    const sorted = [...shown].sort((a, b) => (reverse ? -1 : 1) * a.localeCompare(b, "de"));
    return shown.join("|") === sorted.join("|");
  };
  if (isMobile) {
    // Phones: the column heads are hidden; a column choice and an order button sort instead.
    await page.getByRole("combobox", { name: "Sortieren nach" }).selectOption("name");
    await expect(page).toHaveURL(/sort=name/);
    await expect.poll(inNameOrder(false)).toBe(true);
    await page.getByRole("link", { name: /Reihenfolge umkehren/ }).click();
  } else {
    const head = page.getByRole("columnheader", { name: "Tour" });
    await head.getByRole("link").click();
    await expect(page).toHaveURL(/sort=name/);
    await expect(head).toHaveAttribute("aria-sort", "ascending");
    await expect.poll(inNameOrder(false)).toBe(true);
    await head.getByRole("link").click();
    await expect(head).toHaveAttribute("aria-sort", "descending");
  }
  await expect(page).toHaveURL(/order=desc/);
  await expect.poll(inNameOrder(true)).toBe(true);
});

test("shows the journeys behind the travel time on the tour's page", async ({ page }) => {
  await page.goto("/?activity=ski-tour");
  await openTour(page, /Rügge Tälti/);
  const details = page.getByRole("article");
  // Every sample journey to and from Gruebe takes 2:30 h: the earliest there and the
  // latest back before twilight count. The date is tomorrow, so the way back depends on the season.
  // The times show at the start, the rest in a note.
  const there = page.getByRole("dialog", { name: "Kürzeste Hinfahrt" });
  await expect(there).toBeHidden();
  await details.getByRole("button", { name: "Hinfahrt 05:30–08:00" }).click();
  await expect(there).toContainText("Kürzeste Hinfahrt (2:30 h, früheste)");
  await expect(there).toContainText(/05:30\s*Zürich HB\s*08:00\s*Gruebe/);
  // Each journey opens in SBB's timetable, through a link of its own.
  await expect(there.getByRole("link", { name: /^Kürzeste Hinfahrt auf sbb\.ch/ })).toHaveAttribute(
    "href",
    /^https:\/\/www\.sbb\.ch\/de\?stops=Z%C3%BCrich\+HB_I\d+%7EGruebe_I/,
  );
  await page.keyboard.press("Escape");
  await details.getByRole("button", { name: /^Rückfahrt \d\d:\d\d–\d\d:\d\d$/ }).press("Enter");
  const home = page.getByRole("dialog", { name: "Kürzeste Rückfahrt" });
  await expect(home).toContainText("Kürzeste Rückfahrt (2:30 h, späteste)");
  await expect(home.getByRole("link", { name: /^Kürzeste Rückfahrt auf sbb\.ch/ })).toHaveAttribute(
    "href",
    /^https:\/\/www\.sbb\.ch\/de\?stops=Gruebe_I\d+%7EZ%C3%BCrich\+HB_I/,
  );
});

test("limits the travel time there and back", async ({ page }) => {
  await page.goto("/?activity=ski-tour");
  await page.getByRole("slider", { name: "Reisezeit höchstens" }).fill("6");
  await expect(page).toHaveURL(/travel-max=6/);
  await count(page, 3);
  expect(await titles(page)).not.toContainEqual(expect.stringContaining("Uf der Flue"));
});

test("says when there are no connections for a day yet", async ({ page }) => {
  await page.goto("/?date=2099-01-01&activity=ski-tour");
  await expect(page.getByRole("status").filter({ hasText: "Noch keine Verbindungen" })).toBeVisible();
  // Nor a forecast: the rating filters don't apply, so all tours show.
  // The rating columns stay, each cell saying why it is empty.
  await expect(page.getByRole("img", { name: "Keine Angabe", includeHidden: true }).first()).toBeAttached();
  await count(page, 4);
  await expect(page.getByRole("option", { name: "Reisezeit" })).toHaveCount(0);
});

test("rates weather and conditions, and shows only good days by default", async ({ page, isMobile, today }) => {
  // The sample's day after tomorrow: storm at the Oberalp traverse, thin snow at Rügge Tälti.
  await page.goto(`/?date=${daysAfter(today, 2)}&activity=ski-tour`);
  await count(page, 2);
  expect(await titles(page)).not.toContainEqual(expect.stringContaining("Maighels"));
  expect(await titles(page)).not.toContainEqual(expect.stringContaining("Rügge Tälti"));

  await advanced(page);
  await page.getByRole("group", { name: "Wetter", exact: true }).getByText("Beliebig").click();
  await expect(page).toHaveURL(/weather=any/);
  await count(page, 3);
  await page.getByRole("group", { name: "Verhältnisse", exact: true }).getByText("Mittel").click();
  await expect(page).toHaveURL(/conditions=fair/);
  await count(page, 4);
  await expect(page.getByRole("button", { name: "Wetter: Beliebig entfernen" })).toBeVisible();

  const title = page.getByRole("row", { name: /Maighels/ });
  const traverse = isMobile ? await openRow(page, title) : title;
  if (!isMobile) {
    await expect(page.getByRole("columnheader", { name: "Wetter" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Verhältnisse" })).toBeVisible();
  }
  // The rating opens a note with all its reasons, on click and not on hover.
  const rating = traverse.getByRole("button", { name: "Schlecht" });
  const note = page.getByRole("dialog", { name: "Wetter" });
  await rating.hover();
  await expect(note).toBeHidden();
  await rating.click();
  await expect(note).toContainText(/^Schlecht/);
  await expect(note.getByRole("listitem")).toHaveText([/^Böen 78 km\/h/, /^Windchill -22 °C/]);
  await rating.click();
  await expect(note).toBeHidden();
  await openTour(page, /Maighels/);
  const details = page.getByRole("article");
  // The way there at the first waypoint, the way home at the last.
  const there = await details.getByRole("button", { name: /^Hinfahrt / }).boundingBox();
  const home = await details.getByRole("button", { name: /^Rückfahrt / }).boundingBox();
  expect(there?.y).toBeLessThan(home?.y ?? 0);
  await expect(details.locator("summary")).toHaveCount(0);
  // The ratings above the waypoints, their reasons in a note.
  const weatherValue = details.locator("dt", { hasText: /^Wetter$/ }).locator("+ dd");
  const word = weatherValue.getByRole("button", { name: "Schlecht" });
  const reason = weatherValue.getByText(/^Böen 78 km\/h/);
  await expect(reason).toBeHidden();
  await word.press("Enter");
  await expect(reason).toBeVisible();
  await word.press("Escape");
  await expect(reason).toBeHidden();
  await expect(details.locator("dt", { hasText: /^Verhältnisse$/ })).toBeVisible();
  const ratingBox = await weatherValue.boundingBox();
  expect(ratingBox?.y).toBeLessThan(there?.y ?? 0);
  // The weather for the morning and the afternoon and the snow at each waypoint, in one table.
  const waypoints = details.locator("section").filter({ has: page.getByRole("heading", { name: "Wegpunkte" }) });
  const table = waypoints.getByRole("table").filter({ visible: true });
  await expect(table).toHaveCount(1);
  await expect(table.getByRole("columnheader", { name: "Böen in km/h" }).first()).toBeVisible();
  // The stormy gust is marked poor and read out; the reason is in the rating's note only.
  const poorGust = table.getByRole("cell", { name: "78 (Schlecht)" }).first();
  await expect(poorGust).toBeVisible();
  await expect(poorGust).not.toHaveAttribute("title");
  await expect(table.getByRole("cell").getByRole("button")).toHaveCount(0);
  await expect(table.getByRole("columnheader", { name: "Schneehöhe laut Prognose in cm" })).toBeVisible();
  // Only what a ski tour's rating uses, and the snow that helps judge the forecast: no heat, no rain before.
  await expect(table.getByRole("columnheader", { name: "Neuschnee der letzten 24 Stunden in cm" })).toBeVisible();
  await expect(table.getByRole("columnheader", { name: "Wärmste Stunde in °C" })).toHaveCount(0);
  await expect(table.getByRole("columnheader", { name: /^Regen der letzten 48 Stunden/ })).toHaveCount(0);
  if (isMobile) {
    // Phones: a row each for the morning and the afternoon.
    await expect(table.getByRole("rowheader", { name: "Vormittag" }).first()).toBeAttached();
  } else {
    // Wider: one row per waypoint, a group of columns each for the weather in the morning and the afternoon, and the conditions.
    for (const group of ["Wetter Vormittag", "Wetter Nachmittag", "Verhältnisse"]) {
      await expect(table.getByRole("columnheader", { name: group, exact: true })).toBeVisible();
    }
  }
  await expect(table).toContainText("78");
  // The hut on the way is a waypoint too, with its own icon.
  await expect(table.getByRole("img", { name: "Hütte oder Gasthaus" })).toBeVisible();
  await expect(table).toContainText("Maighels Camona da");
  // Every waypoint with a MeteoSwiss page links it the same way: its own, or its village's.
  await expect(table.getByRole("link", { name: /^Prognose Six Madun/ })).toHaveAttribute(
    "href",
    "https://www.meteoschweiz.admin.ch/lokalprognose/six-madun.html",
  );
  await expect(table.getByRole("link", { name: /^Prognose Andermatt/ })).toHaveAttribute(
    "href",
    "https://www.meteoschweiz.admin.ch/lokalprognose/andermatt/6490.html",
  );
  // When the forecast was made, once, without a link. The sample has no avalanche bulletin past tomorrow.
  const source = details.getByText(/^Prognose MeteoSwiss vom \d/);
  await expect(source).toHaveCount(1);
  await expect(source.getByRole("link")).toHaveCount(0);
  await expect(details).toContainText("Kein Lawinenbulletin");
  await expect(table.getByRole("link", { name: /^Lawinenbulletin/ })).toHaveCount(0);
  // Measured snow, linked under the nearest waypoint: Andermatt has SLF's observer station on White Risk.
  await expect(table.getByRole("link", { name: /^Schneestation Andermatt/ })).toHaveAttribute(
    "href",
    "https://whiterisk.ch/de/conditions/measurements/station/BEOB/2AN0",
  );
});

test("shows the last three reports of a tour, each linked to Camptocamp, and all when asked", async ({ page }) => {
  await page.goto("/?activity=ski-tour");
  await openTour(page, /Uf der Flue/);
  const details = page.getByRole("article");
  await expect(details.getByRole("heading", { name: "Tourenberichte" })).toBeVisible();
  // The sample's two outings, two and five days ago, and an older one: newest first.
  const rows = details.getByRole("row").filter({ has: page.getByRole("link", { name: /^Bericht vom / }) });
  await expect(rows).toHaveCount(3);
  await expect(details.getByRole("columnheader", { name: "Schwierigkeit" })).toBeVisible();
  await expect(rows.nth(0).getByRole("cell")).toHaveText([/^\w\w\./, "L", "Gut"]);
  await expect(rows.nth(1).getByRole("cell")).toHaveText([/^\w\w\./, "L", "Mittel"]);
  await expect(rows.first().getByRole("link")).toHaveAttribute("href", "https://www.camptocamp.org/outings/1864292");
  await expect(rows.nth(2)).toContainText("Sa., 10.2.2024");
  await expect(details.getByRole("heading", { name: "Tourenberichte" })).toBeVisible();
  const oldest = details.getByRole("link", { name: "Bericht vom Sa., 10.2.2018 auf Camptocamp" });
  await expect(oldest).toHaveCount(0);
  const all = details.getByRole("button", { name: "Alle Berichte anzeigen" });
  await all.press("Enter");
  await expect(oldest).toBeFocused();
  await expect(all).toHaveCount(0);
});

test("shows a tour's last report when none is recent, and says when there is none", async ({ page }) => {
  await page.goto("/?activity=ski-tour");
  await openTour(page, /Maighels/);
  const details = page.getByRole("article");
  await expect(details.getByRole("link", { name: "Bericht vom Sa., 2.3.2019 auf Camptocamp" })).toBeVisible();
  await expect(details.getByRole("button", { name: "Alle Berichte anzeigen" })).toHaveCount(0);
  await page.goto("/?activity=ski-tour");
  await openTour(page, /Rügge Tälti/);
  await expect(details.getByText("Keine Tourenberichte.")).toBeVisible();
});

test("keeps a URL that spells out default filters", async ({ page, today }) => {
  // Tomorrow is the default date and 8 h the default travel limit: the same search as "/".
  const url = `/?date=${daysAfter(today, 1)}&activity=ski-tour&travel-max=8`;
  await page.goto(url);
  await count(page, 4);
  // The filters apply a change after a 300 ms pause; give a rewrite time to happen.
  await page.waitForTimeout(1000);
  expect(new URL(page.url()).search).toBe(url.slice(1));
});

test("shows the avalanche danger at each waypoint, with a link to SLF's bulletin", async ({ page }) => {
  // The sample's tomorrow, the default date, has a bulletin: Nördliche Urseren at the Oberalp pass, Südliches
  // Tavetsch further up. No "?date=…": the filters drop a default date from the URL, which re-renders the page.
  await page.goto("/?activity=ski-tour");
  await openTour(page, /Maighels/);
  const details = page.getByRole("article");
  const table = details.getByRole("table").filter({ visible: true });
  await expect(table.getByRole("columnheader", { name: "Lawinengefahr (Stufe)" })).toBeVisible();
  // Each warning region's bulletin, a PDF from SLF, is linked once, however many waypoints are in the region.
  await expect(table.getByRole("link", { name: /^Lawinenbulletin Nördliche Urseren \(PDF\)/ })).toHaveAttribute(
    "href",
    "https://aws.slf.ch/api/bulletin/document/regional/de/2223",
  );
  await expect(table.getByRole("link", { name: /^Lawinenbulletin Südliches Tavetsch \(PDF\)/ })).toHaveCount(1);
  // The level is read out, without a hover text; SLF's problems and texts are left to its PDF.
  await expect(table.getByText("Mässig (2=)").first()).toBeAttached();
  await expect(table.locator('[title*="Mässig"]')).toHaveCount(0);
  await expect(details.locator("summary")).toHaveCount(0);
  // One as-of line per source.
  await expect(details.getByText(/^Prognose MeteoSwiss vom \d/)).toHaveCount(1);
  await expect(details.getByText(/^Lawinenbulletin SLF vom \d/)).toHaveCount(1);
});

test("explains a filter on click, with a link to the calculations", async ({ page, isMobile }) => {
  await page.goto("/");
  const title = page.getByRole("button", { name: "Reisezeit", exact: true });
  const dialog = page.getByRole("dialog", { name: "Reisezeit" });
  if (!isMobile) {
    // A toggletip: hovering shows nothing.
    await title.hover();
    await expect(dialog).toBeHidden();
  }
  await title.click();
  await expect(title).toHaveAttribute("aria-expanded", "true");
  await expect(dialog).toContainText("Hin- und Rückfahrt mit dem ÖV zusammen");
  await title.click();
  await expect(dialog).toBeHidden();
  // The close button, Escape and a click outside close it; focus goes back to the title.
  await title.click();
  await dialog.getByRole("button", { name: "Schliessen" }).click();
  await expect(dialog).toBeHidden();
  await expect(title).toBeFocused();
  await title.click();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(title).toBeFocused();
  await title.click();
  await page.locator("h1").first().click();
  await expect(dialog).toBeHidden();
  // From the keyboard: Enter opens it, Tab reaches its close button, then its link.
  await title.focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("link", { name: "Mehr dazu" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/berechnungen$/);
  await expect(page.getByRole("heading", { level: 1, name: "So rechnet Gipfelfenster" })).toBeVisible();
});

test("collapses the filters with the Filter button", async ({ page }) => {
  await page.goto("/?travel-max=6");
  const toggle = page.getByRole("button", { name: /^Filter/ });
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await toggle.click();
  await expect(page.getByRole("slider", { name: "Reisezeit höchstens" })).toBeHidden();
  // The count of active filters stays visible on the button.
  await expect(toggle).toContainText("1");
  await toggle.click();
  await expect(page.getByRole("slider", { name: "Reisezeit höchstens" })).toBeVisible();
});

test("remembers the filters but not the date", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("slider", { name: "Reisezeit höchstens" }).fill("6");
  await expect(page).toHaveURL(/travel-max=6/);
  await page.getByRole("combobox", { name: "Datum" }).selectOption({ index: 3 });
  await expect(page).toHaveURL(/date=/);
  await page.goto("/");
  await expect(page).toHaveURL(/travel-max=6/);
  await expect(page).not.toHaveURL(/date=/);
});

test("ignores filters the app no longer has", async ({ page }) => {
  await page.goto("/?activity=ski-tour&type=traverse&days=2&sort=type&hoursMax=6&buffer=0&leave=07%3A00&home=21%3A00");
  await count(page, 4);
});

test("shows what is set in Erweiterte Filter as removable chips", async ({ page }) => {
  await page.goto("/?activity=ski-tour&ascent-max=1100&reports=recent");
  // Open because something is set; screen readers hear the count.
  await expect(page.getByText(/Erweiterte Filter.*2 gesetzt/)).toBeVisible();
  await count(page, 1);
  await page.getByRole("button", { name: "Nur mit Bericht der letzten 14 Tage entfernen" }).click();
  await expect(page).not.toHaveURL(/reports=/);
  await expect(page).toHaveURL(/ascent-max=1100/);
});

test("travel time and difficulty show as chips too, and reset only when a filter is set", async ({ page }) => {
  await page.goto("/?activity=ski-tour&travel-max=6&grade-max=3");
  const reset = page.getByRole("button", { name: "Zurücksetzen" });
  await expect(reset).toBeVisible();
  const travel = page.getByRole("button", { name: "Reisezeit: Bis 6 h entfernen" });
  const grade = page.getByRole("button", { name: /^Schwierigkeit: Bis .+ entfernen$/ });
  await travel.press("Enter");
  await expect(page).not.toHaveURL(/travel-max=/);
  await expect(page).toHaveURL(/grade-max=3/);
  await expect(travel).toHaveCount(0);
  // The focus moves on instead of getting lost with the button.
  await expect(grade).toBeFocused();
  await grade.press("Enter");
  await expect(page).not.toHaveURL(/grade-max=/);
  await expect(reset).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Erweiterte Filter/ })).toBeFocused();
});

test("filter chips are high enough for a thumb on phones", async ({ page, isMobile }) => {
  await page.goto("/?weather=any");
  const chips = [
    page.locator("label").filter({ hasText: /^Skitour$/ }),
    page.getByRole("button", { name: "Wetter: Beliebig entfernen" }),
  ];
  for (const chip of chips) {
    const box = await chip.boundingBox();
    expect(Math.round(box?.height ?? 0)).toBe(isMobile ? 32 : 26);
  }
});

test("filters by ascent with the slider", async ({ page }) => {
  await page.goto("/?activity=ski-tour");
  await advanced(page);
  await page.getByRole("slider", { name: "Aufstieg bis" }).fill("1100");
  await expect(page).toHaveURL(/ascent-max=1100/);
  await count(page, 3);
  await expect(page.getByRole("button", { name: /Aufstieg: Bis 1.100 m entfernen/ })).toBeVisible();
});

test("filters by length, where tours have one", async ({ page }) => {
  await page.goto("/?activity=hike&weather=any&conditions=any&q=pazolastock");
  const hike = page.getByRole("link", { name: /^Pazolastock/ });
  await expect(hike).toBeVisible();
  await advanced(page);
  // The hike is 10 km long.
  await page.getByRole("slider", { name: "Distanz bis" }).fill("9");
  await expect(page).toHaveURL(/distance-max=9/);
  await expect(page.getByText("Ausserhalb deiner Filter")).toBeVisible();
  await page.getByRole("slider", { name: "Distanz bis" }).fill("10");
  await expect(page.getByText("Ausserhalb deiner Filter")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Distanz: Bis 10 km entfernen" })).toBeVisible();
  await page.goto("/?activity=ski-tour&connection=any");
  await expect(page.getByRole("slider", { name: "Aufstieg bis" })).toBeVisible();
  await expect(page.getByRole("slider", { name: "Distanz bis" })).toHaveCount(0);
});

test("has only the columns the tour type has values for", async ({ page }, { project }) => {
  test.skip(project.name === "mobile", "phones have no columns");
  const heads = async (activity: string) => {
    await page.goto(`/?activity=${activity}&connection=any&weather=any&conditions=any`);
    await expect(page.getByRole("columnheader", { name: "Aufstieg" })).toBeVisible();
    return (await page.getByRole("columnheader").allInnerTexts()).map((text) => text.trim());
  };
  expect(await heads("hike")).toEqual(expect.arrayContaining(["Schwierigkeit", "Distanz"]));
  expect(await heads("ski-tour")).not.toContain("Distanz");
  const winterHikes = await heads("winter-hike");
  expect(winterHikes).toContain("Distanz");
  expect(winterHikes).not.toContain("Schwierigkeit");
});

test("shows only tours with a recent report when asked", async ({ page }) => {
  await page.goto("/?activity=ski-tour");
  await count(page, 4);
  await advanced(page);
  const reports = page.getByRole("switch", { name: "Nur mit Bericht der letzten 14 Tage" });
  await expect(reports).toHaveAttribute("aria-checked", "false");
  await reports.click();
  await expect(reports).toHaveAttribute("aria-checked", "true");
  await expect(page).toHaveURL(/reports=recent/);
  // In the sample only the tour from Lauenen has reports.
  await count(page, 1);
  expect(await titles(page)).toEqual([expect.stringContaining("Uf der Flue")]);
  await page.getByRole("button", { name: "Nur mit Bericht der letzten 14 Tage entfernen" }).click();
  await expect(page).not.toHaveURL(/reports=/);
  await count(page, 4);
});

test("lists closed tours without a detour only when asked, and asks only where closures are shown", async ({
  page,
}) => {
  const label = "Auch gesperrte Touren ohne Umleitung";
  const query = "connection=any&weather=any&conditions=any";
  await page.goto(`/?activity=cycling-tour&${query}`);
  const ride = page.getByRole("link", { name: /^Lungererseerundfahrt/ });
  // The link sets an advanced filter, so they are open.
  const closed = page.getByRole("switch", { name: label });
  await expect(closed).not.toBeChecked();
  await expect(ride).toHaveCount(0);
  await closed.click();
  await expect(page).toHaveURL(/closed=any/);
  await expect(ride).toBeVisible();
  // A search by name finds it anyway and says why it is left out.
  await page.goto(`/?activity=cycling-tour&${query}&q=lungerer`);
  await expect(page.getByText("Gesperrt ohne Umleitung")).toBeVisible();
  // This hike's closure has a detour.
  await page.goto("/?activity=hike&weather=any&conditions=any&q=pazolastock");
  await expect(page.getByRole("link", { name: /^Pazolastock/ })).toBeVisible();
  await expect(page.getByText("Gesperrt ohne Umleitung")).toHaveCount(0);
  await page.goto("/?activity=ski-tour&connection=any");
  await expect(page.getByRole("switch", { name: "Auch Touren ohne ÖV-Verbindung" })).toBeVisible();
  await expect(page.getByRole("switch", { name: label })).toHaveCount(0);
});

test("finds tours by title or target, in the list and on the map", async ({ page }) => {
  await page.goto("/?activity=ski-tour");
  await count(page, 4);
  const search = page.getByRole("textbox", { name: "Tour oder Ziel suchen" });
  await search.fill("furflue");
  await expect(page).toHaveURL(/[?&]q=furflue/);
  await count(page, 1);
  expect(await titles(page)).toEqual([expect.stringContaining("Fürflue")]);
  // The search stays while the panel is collapsed.
  await page.getByRole("button", { name: /^Filter/ }).click();
  await expect(search).toBeVisible();
  await page.getByRole("link", { name: "Karte", exact: true }).click();
  await expect(page).toHaveURL(/q=furflue.*view=map/);
  await expect(search).toHaveValue("furflue");
  await page.getByRole("button", { name: "Suche löschen" }).click();
  await expect(search).toBeFocused();
  await expect(page).not.toHaveURL(/q=/);
  // Not remembered for the next visit.
  await search.fill("furflue");
  await expect(page).toHaveURL(/q=furflue/);
  await page.goto("/");
  await expect(search).toHaveValue("");
  await count(page, 4);
});

test("finds tours by name outside the filters too, and says why they are outside", async ({ page }) => {
  // Goretzmettlen takes 220 minutes, Rügge Tälti 300.
  await page.goto("/?activity=ski-tour&q=von&travel-max=4");
  await count(page, 2);
  const outside = page
    .locator("tbody")
    .filter({ has: page.getByRole("rowheader", { name: "Ausserhalb deiner Filter" }) });
  await expect(page.locator("tbody").first()).toContainText("Goretzmettlen");
  await expect(outside).not.toContainText("Goretzmettlen");
  await expect(outside.getByRole("row", { name: /Rügge Tälti/ })).toContainText("Reisezeit");
  // Without a name the filters hide it again.
  await page.getByRole("button", { name: "Suche löschen" }).click();
  await count(page, 1);
  await expect(outside).toHaveCount(0);

  await page.getByRole("textbox", { name: "Tour oder Ziel suchen" }).fill("xyzzy");
  await expect(page.getByText("Keine Tour mit diesem Namen.")).toBeVisible();
});

test("links the other activities with tours of that name", async ({ page }) => {
  await page.goto("/?activity=ski-tour&q=pazolastock");
  await page.getByRole("list", { name: "Auch bei:" }).getByRole("link", { name: "Wandern (1)" }).click();
  await expect(page).toHaveURL(/activity=hike.*q=pazolastock|q=pazolastock.*activity=hike/);
  await expect(page.getByRole("radio", { name: "Wandern", exact: true })).toBeChecked();
  expect(await titles(page)).toEqual([expect.stringContaining("Pazolastock")]);
});

test("limits the grade and the descent with sliders", async ({ page }) => {
  await page.goto("/?activity=ski-tour");
  await count(page, 4);
  const hardest = page.getByRole("slider", { name: "Schwierigkeit bis" });
  await expect(hardest).toHaveAttribute("aria-valuetext", "EX");
  await hardest.fill("6");
  await expect(hardest).toHaveAttribute("aria-valuetext", "AS");
  await expect(page).toHaveURL(/grade-max=6/);
  // One of the four has no grade.
  await count(page, 3, 4);
  await hardest.fill("7");
  await expect(page).not.toHaveURL(/grade-/);
  await count(page, 4);

  await advanced(page);
  await page.getByRole("slider", { name: "Abstieg bis" }).fill("100");
  await expect(page).toHaveURL(/descent-max=100/);
  await count(page, 0, 4);
  await page.getByRole("button", { name: /^Abstieg: Bis 100 m entfernen$/ }).click();
  await expect(page).not.toHaveURL(/descent-/);
  await count(page, 4);
});

test("draws the travel slider like the others, and a click on its track moves it", async ({ page }) => {
  await page.goto("/?activity=ski-tour");
  const travel = page.getByRole("slider", { name: "Reisezeit höchstens" });
  // A native slider gets a brighter color from iOS in dark mode.
  await expect(travel).toHaveCSS("appearance", "none");
  await expect(page.getByRole("slider", { name: "Schwierigkeit bis" })).toHaveCSS("appearance", "none");
  await travel.click();
  await expect(travel).not.toHaveValue("8");
  await expect(page).toHaveURL(/travel-max=/);
});

test("both handles of the grade slider can be moved off its hard end again", async ({ page }) => {
  await page.goto("/?activity=ski-tour&grade-min=7");
  const easiest = page.getByRole("slider", { name: "Schwierigkeit von" });
  await expect(easiest).toHaveValue("7");
  await easiest.scrollIntoViewIfNeeded();
  const box = await easiest.boundingBox();
  if (!box) {
    throw new Error("The slider isn't shown.");
  }
  await page.mouse.move(box.x + box.width - 10, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 10, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(easiest).toHaveValue("1");
});

test("lists tours with a connection until the others are asked for", async ({ page }) => {
  await page.goto("/?activity=snowshoe-tour&weather=any&conditions=any");
  await count(page, 4, 6);
  await advanced(page);
  await page.getByText("Auch Touren ohne ÖV-Verbindung", { exact: true }).click();
  await expect(page).toHaveURL(/connection=any/);
  await count(page, 6, 6);
  await page.getByRole("button", { name: "Auch Touren ohne ÖV-Verbindung entfernen" }).click();
  await expect(page).not.toHaveURL(/connection=/);
  await count(page, 4, 6);
});

test("links a snowshoe tour of swisstopo and the SAC to the SAC's route portal", async ({ page }) => {
  // WT3- belongs to WT3.
  await page.goto("/?activity=snowshoe-tour&grade-min=3&grade-max=3");
  await openTour(page, /Von Les Rosalys/);
  await expect(page.getByRole("link", { name: /^SAC: Crête du Moléson: Von Les Rosalys/ })).toHaveAttribute(
    "href",
    "https://www.sac-cas.ch/de/huetten-und-touren/sac-tourenportal/9172/schneeschuhtouren/4775",
  );
});

test("links a signposted snowshoe trail without a page on SchweizMobil to swisstopo's map", async ({ page }) => {
  await page.goto("/?activity=snowshoe-tour&connection=any&weather=any&conditions=any");
  await openTour(page, /Realp-Goldfinger/);
  await expect(page.getByText("Keine Tourenbeschreibung.")).toBeVisible();
  await expect(page.getByRole("link", { name: /^map\.geo\.admin\.ch: Realp-Goldfinger/ })).toHaveAttribute(
    "href",
    /^https:\/\/map\.geo\.admin\.ch\/#\/map\?.*layers=ch\.astra\.schneeschuhwanderwege$/,
  );
});

test("filters snowshoe tours by grade", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Schneeschuhtour", { exact: true }).click();
  await expect(page.locator("#filter-grade-skitouring")).toBeHidden();
  await page.getByRole("slider", { name: "Schwierigkeit bis" }).fill("1");
  await expect(page).toHaveURL(/activity=snowshoe-tour&grade-max=1/);
  await count(page, 1, 6);
});

test("shows the grade slider of each tour type", async ({ page }) => {
  await page.goto("/");
  // An activity with an underscore: Tailwind would read it as a space in the selector.
  await page.getByText("Klettern", { exact: true }).click();
  await expect(page).toHaveURL(/activity=climbing/);
  await expect(page.locator("#filter-grade-rock_climbing")).toBeVisible();
  await expect(page.locator("#filter-grade-skitouring")).toBeHidden();
});

test("says when no tour fits", async ({ page }) => {
  await page.goto("/?activity=ski-tour&ascent-max=100");
  await expect(page.getByText("Keine Tour passt zu diesen Filtern.")).toBeVisible();
});

test("keeps the chosen theme", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Dunkel", { exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("links to the privacy and legal pages", async ({ page }) => {
  await page.goto("/?activity=ski-tour");
  await page.getByRole("link", { name: "Datenschutz" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Datenschutzerklärung" })).toBeVisible();
  await page.getByRole("link", { name: "Impressum" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Impressum" })).toBeVisible();
  await page.getByRole("link", { name: "Zurück zu Gipfelfenster" }).click();
  await count(page, 4);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("shows the grade slider of the tour type", async ({ page }) => {
    await page.goto("/?activity=ice-climbing");
    await expect(page.locator("#filter-grade-ice_climbing")).toBeVisible();
    await expect(page.locator("#filter-grade-skitouring")).toBeHidden();
  });

  test("filters with the apply button", async ({ page }) => {
    await page.goto("/");
    await page.getByText("Schneeschuhtour", { exact: true }).click();
    // Only WT2.
    await page.getByRole("slider", { name: "Schwierigkeit von" }).fill("2");
    await page.getByRole("slider", { name: "Schwierigkeit bis" }).fill("2");
    await page.getByRole("button", { name: "Anwenden" }).click();
    await expect(page).toHaveURL(/grade-max=2/);
    await count(page, 1, 6);
  });

  test("submits each tour type's grades, also with the hikes' slider disabled", async ({ page }) => {
    await page.goto("/?activity=hike&barrier-free=only");
    await page.getByText("Eisklettern", { exact: true }).click();
    await page.getByRole("slider", { name: "Schwierigkeit von" }).fill("2");
    await page.getByRole("button", { name: "Anwenden" }).click();
    await expect(page).toHaveURL(/activity=ice-climbing/);
    // The links on the page have the grade the server read.
    await expect(page.locator('a[href*="activity=ice-climbing&grade-min=2&view=map"]')).toBeVisible();
  });
});

test("filters hikes for barrier-free trails, by their level for wheelchairs", async ({ page }) => {
  await page.goto("/?activity=hike&weather=any&conditions=any");
  const grade = page.getByRole("slider", { name: "Schwierigkeit von" });
  await expect(grade).toBeVisible();
  await page.getByRole("button", { name: /^Erweiterte Filter/ }).click();
  const level = page.getByRole("slider", { name: "Schwierigkeit im Rollstuhl bis" });
  await expect(level).toBeDisabled();
  // The switch moves nothing: the filters above and below it stay as far apart. The click may scroll the page.
  const top = async (name: string) => (await page.getByRole("group", { name }).boundingBox())?.y ?? NaN;
  const distance = async () => (await top("Wetter")) - (await top("Reisezeit"));
  const before = await distance();
  await page.getByRole("switch", { name: "Nur hindernisfreie Wege" }).click();
  // They are all T1. The sample has none.
  await expect(grade).toBeDisabled();
  await expect(level).toBeEnabled();
  expect(await distance()).toBeCloseTo(before, 0);
  await count(page, 0, 22);
  await level.fill("1");
  await expect(page).toHaveURL(/barrier-free=only&barrier-free-max=1/);
  // A link with the filter opens the advanced filters.
  await page.reload();
  await expect(level).toBeVisible();
  await page.getByRole("button", { name: "Hindernisfrei: Bis Leicht entfernen" }).click();
  await expect(page).not.toHaveURL(/barrier-free/);
  await expect(grade).toBeEnabled();
  await count(page, 22, 22);
});

test("scrolls back to the top with the button in the corner", async ({ page }) => {
  await page.goto("/?date=2099-01-01");
  const button = page.getByRole("button", { name: "Nach oben" });
  await expect(button).toHaveCount(0);
  // Room to scroll on any screen, even with only a few sample tours.
  await page.evaluate(() => {
    document.body.style.paddingBottom = "3000px";
    window.scrollTo(0, 1000);
  });
  await button.click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(button).toHaveCount(0);
});

test("keeps the station travel starts from when a filter changes, and remembers it", async ({ page }) => {
  await page.goto("/?from=8509000");
  await page.getByRole("slider", { name: "Reisezeit höchstens" }).fill("6");
  await expect(page).toHaveURL(/from=8509000.*travel-max=6/);
  await page.goto("/");
  await expect(page).toHaveURL(/from=8509000/);
});

test("picks the station travel starts from by its name", async ({ page }) => {
  await page.goto("/");
  const field = page.getByRole("combobox", { name: "Haltestelle, ab der du reist" });
  await expect(field).toHaveValue("Zürich HB");
  // The × empties the field and keeps the focus there.
  await page.getByRole("button", { name: "Eingabe löschen" }).click();
  await expect(field).toHaveValue("");
  await expect(field).toBeFocused();
  await field.pressSequentially("Ander");
  await page.getByRole("option", { name: "Andermatt" }).click();
  await expect(page).toHaveURL(/from=8501003/);
  await expect(field).toHaveValue("Andermatt");
  // By keyboard: the arrow keys move through the list, Enter picks.
  await field.fill("Oberal");
  await expect(page.getByRole("option", { name: "Oberalppass" })).toBeVisible();
  await field.press("ArrowDown");
  await field.press("Enter");
  await expect(page).toHaveURL(/from=8501002/);
  // A whole name at once, as pasted, before its suggestions have arrived.
  await field.fill("Lauenen");
  await expect(page).toHaveURL(/from=8501004/);
  // No match: a status line says so, and the list stays closed.
  await field.fill("Qqqq");
  await expect(page.getByRole("status").filter({ hasText: "Keine Haltestelle gefunden" })).toBeVisible();
  await expect(field).toHaveAttribute("aria-expanded", "false");
});

test("winter hikes have no grade, and stay listed on days without an avalanche bulletin", async ({
  page,
  isMobile,
  today,
}) => {
  await page.goto("/?activity=winter-hike");
  const title = page.getByRole("row", { name: /Andermatt Reussenbiel/ });
  await expect(title).toBeVisible();
  await expect(page.getByRole("slider", { name: "Schwierigkeit bis" })).toHaveCount(0);
  const row = isMobile ? await openRow(page, title) : title;
  // Today's bulletin rates the conditions.
  await expect(row.getByRole("button", { name: /^(Gut|Mittel|Schlecht)$/ })).toHaveCount(2);
  // After tomorrow nothing does, and the default filter "good" still lists the tour.
  await page.goto(`/?activity=winter-hike&date=${daysAfter(today, 3)}`);
  await expect(title).toBeVisible();
  await openTour(page, /Andermatt Reussenbiel/);
  const missing = page.getByRole("button", { name: "Keine Angabe" });
  // The target (a loop without a summit) and the conditions; the grade isn't there at all.
  await expect(missing).toHaveCount(2);
  await expect(page.getByRole("term").filter({ hasText: "Distanz" })).toHaveCount(1);
  await expect(page.getByRole("term").filter({ hasText: "Schwierigkeit" })).toHaveCount(0);
  await missing.last().click();
  await expect(page.getByText(/zählt nur die Lawinengefahr/)).toBeVisible();
  await expect(page.getByRole("link", { name: /^map\.geo\.admin\.ch: Andermatt/ })).toHaveAttribute(
    "href",
    /ch\.astra\.winterwanderwege/,
  );
});

test("cross-country trails have a level, the snow depth instead of rated conditions, and a link to their page", async ({
  page,
  isMobile,
}) => {
  await page.goto("/?activity=cross-country-ski&grade-max=1");
  const title = page.getByRole("row", { name: /Andermatt-Loipe/ });
  await expect(title).toBeVisible();
  const row = isMobile ? await openRow(page, title) : title;
  await expect(row.getByText("Leicht")).toBeVisible();
  // The weather only.
  await expect(row.getByRole("button", { name: /^(Gut|Mittel|Schlecht)$/ })).toHaveCount(1);
  await row.getByRole("button", { name: "Schnee 80 cm" }).click();
  await expect(row.getByText("Loipen bewertet Gipfelfenster nicht.")).toBeVisible();
  await page.goto("/?activity=cross-country-ski&grade-min=2");
  await expect(title).toHaveCount(0);
  await page.goto("/?activity=cross-country-ski");
  await openTour(page, /Andermatt-Loipe/);
  await expect(page.getByRole("link", { name: /^SchweizMobil: Andermatt-Loipe/ })).toHaveAttribute(
    "href",
    "https://schweizmobil.ch/de/langlaufen/route-471",
  );
  await expect(page.getByText("Klassisch, Skating")).toBeVisible();
  await expect(page.getByRole("link", { name: /^imholzsport-andermatt\.ch/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Schnee 80 cm" })).toBeVisible();
});

test("cross-country trails can be filtered by style, other tours can't", async ({ page }) => {
  await page.goto("/?activity=cross-country-ski");
  await page.getByRole("button", { name: "Erweiterte Filter" }).click();
  const style = page.getByRole("group", { name: "Stil" });
  await style.getByText("Skating").click();
  await expect(page).toHaveURL(/style=skating/);
  await expect(page.getByRole("button", { name: /Stil: Skating/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Andermatt-Loipe/ })).toBeVisible();
  await page.getByText("Skitour", { exact: true }).click();
  await expect(style).toBeHidden();
  await expect(page).not.toHaveURL(/style=/);
});

test("the calculations page shows each value's limits side by side and opens its details from the keyboard", async ({
  page,
}) => {
  await page.goto("/berechnungen");
  const gusts = page
    .locator("h3#boeen ~ table")
    .filter({ has: page.getByText("Grenzwerte") })
    .first();
  await expect(gusts.getByRole("rowheader", { name: /Skitour, Schneeschuhtour/ })).toBeVisible();
  const details = page.locator("details").first();
  await details.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(details).toHaveAttribute("open", "");
});

test("Mehr anzeigen adds the next tours below the first ones, each once", async ({ page }) => {
  // The 22 hikes, with every rating shown: 20 at first, then the other 2.
  await page.goto("/?activity=hike&weather=any&conditions=any");
  const tourLinks = tourTitles(page);
  await expect(tourLinks).toHaveCount(20);
  const more = page.getByRole("link", { name: "Mehr anzeigen (20 von 22)" });
  const response = page.waitForResponse((r) => r.url().includes("/api/tours?") && r.url().includes("page=2"));
  await more.click();
  expect((await response).ok()).toBe(true);
  await expect(tourLinks).toHaveCount(22);
  expect(new Set(await titles(page)).size).toBe(22);
  // Screen readers hear what was added, and focus is on the first new tour.
  await expect(
    page.getByRole("status").filter({ hasText: "2 weitere Touren geladen, 22 von 22 angezeigt." }),
  ).toBeAttached();
  await expect(tourLinks.nth(20)).toBeFocused();
  await expect(page).not.toHaveURL(/page=2/);
  await expect(more).toBeHidden();
});

test("Back undoes the last filter change, and a slider's moves are one step", async ({ page }) => {
  await page.goto("/?activity=ski-tour");
  await count(page, 4);
  const reports = page.getByRole("switch", { name: "Nur mit Bericht der letzten 14 Tage" });
  await advanced(page);
  await reports.click();
  await expect(page).toHaveURL(/reports=recent/);
  await count(page, 1);

  // Two moves with a pause between them, long enough for each to reach the URL.
  const slider = page.getByRole("slider", { name: "Reisezeit" });
  await slider.fill("6");
  await expect(page).toHaveURL(/travel-max=6/);
  await slider.fill("5");
  await expect(page).toHaveURL(/travel-max=5/);

  await page.goBack();
  await expect(page).not.toHaveURL(/travel-max/);
  await expect(page).toHaveURL(/reports=recent/);
  await expect(reports).toBeChecked();
  await page.goBack();
  await expect(page).not.toHaveURL(/reports=/);
  await expect(reports).not.toBeChecked();
  await count(page, 4);
  // Going back adds no step of its own, so forward still works after the filters' pause.
  await page.waitForTimeout(600);
  await page.goForward();
  await expect(page).toHaveURL(/reports=recent/);
  await expect(reports).toBeChecked();
  await count(page, 1);
});
