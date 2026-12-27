import { expect, test, type Page } from "@playwright/test";

// The sample tours (npm run e2e:db): 4 ski tours (ascent 1250, 1100, 900 and 600 m,
// one without a grade, one traverse), 4 snowshoe tours (WT1, WT2, and two routes with WT3- to one target, from swisstopo and the SAC) and 22 hikes (one,
// 20 copies of it and one of Wanderland, so they fill two pages), with hourly
// connections from Zürich HB for 14 days from today. Travel there and back: Goretzmettlen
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
const advanced = (page: Page) => page.getByText("Erweiterte Filter").click();

const titles = (page: Page) =>
  page.getByRole("link", { name: /auf (Camptocamp|SchweizMobil|SAC-Tourenportal)/ }).allTextContents();

test("home page shows the name and the safety note", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Gipfelfenster" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Hinweis" })).toContainText(
    "Die Bewertungen sind Hinweise, um Touren einzugrenzen, keine Aussage darüber, ob eine Tour sicher ist.",
  );
});

test("lists ski tours with a link to Camptocamp, without durations or stops", async ({ page, isMobile }) => {
  await page.goto("/");
  await count(page, 4);
  const row = page.getByRole("row", { name: /Rügge Tälti/ });
  await expect(row.getByRole("link", { name: /Rügge Tälti auf Camptocamp/ })).toHaveAttribute(
    "href",
    "https://www.camptocamp.org/routes/48889/de",
  );
  // No stop in the visible row; it only appears in the journeys, behind the travel time.
  expect(await row.innerText()).not.toContain("Gruebe");
  await expect(page.getByRole("table").getByText(/Dauer|Puffer|SBB/)).toHaveCount(0);
  if (!isMobile) {
    await expect(row).toContainText("WS+");
    await expect(row.getByRole("img", { name: "Rundtour" })).toBeVisible();
    for (const name of ["Art", "Schwierigkeit", "Aufstieg", "Abstieg", "Höchster Punkt", "Reisezeit"]) {
      await expect(page.getByRole("columnheader", { name })).toBeVisible();
    }
    await expect(row).toContainText("5:00 h");
  }
});

test("sorts by travel time by default, and by any column either way", async ({ page, isMobile }) => {
  await page.goto("/");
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

test("shows the journeys behind the travel time", async ({ page, isMobile }) => {
  await page.goto("/");
  const row = page.getByRole("row").filter({ hasText: "Rügge Tälti" });
  if (!isMobile) {
    // The cell is plain text: the journeys are in the details.
    await expect(row.getByRole("cell", { name: "5:00 h", exact: true })).toBeVisible();
    await expect(row.getByRole("button", { name: "5:00 h" })).toHaveCount(0);
  }
  // Every row's chevron opens its details, on every width.
  const toggle = page.getByRole("button", { name: /Details zu .*Rügge Tälti anzeigen/ });
  await toggle.click();
  await expect(page.getByRole("button", { name: /Details zu .*Rügge Tälti ausblenden/ })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  const details = page.locator("[id^=tour-details-]").filter({ visible: true });
  if (isMobile) {
    // Phones: the fold-out also holds the values that are columns from sm up.
    await expect(details).toContainText("WS+");
    await expect(details).toContainText("Rundtour");
  }
  // Every sample journey to and from Gruebe takes 2:30 h: the earliest there and the
  // latest back before twilight count. The date is tomorrow, so the way back depends on the season.
  await expect(details).toContainText("Kürzeste Hinfahrt (2:30 h, früheste)");
  await expect(details).toContainText(/05:30\s*Zürich HB\s*08:00\s*Gruebe/);
  await expect(details).toContainText("Kürzeste Rückfahrt (2:30 h, späteste)");
  // Each journey opens in SBB's timetable, through a link of its own.
  await expect(details.getByRole("link", { name: /^Kürzeste Hinfahrt auf sbb\.ch/ })).toHaveAttribute(
    "href",
    /^https:\/\/www\.sbb\.ch\/de\?stops=Z%C3%BCrich\+HB_I\d+%7EGruebe_I/,
  );
  await expect(details.getByRole("link", { name: /^Kürzeste Rückfahrt auf sbb\.ch/ })).toHaveAttribute(
    "href",
    /^https:\/\/www\.sbb\.ch\/de\?stops=Gruebe_I\d+%7EZ%C3%BCrich\+HB_I/,
  );
});

test("limits the travel time there and back", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("slider", { name: "Reisezeit höchstens" }).fill("6");
  await expect(page).toHaveURL(/travel-max=6/);
  await count(page, 3);
  expect(await titles(page)).not.toContainEqual(expect.stringContaining("Uf der Flue"));
});

test("says when there are no connections for a day yet", async ({ page }) => {
  await page.goto("/?date=2099-01-01");
  await expect(page.getByRole("status").filter({ hasText: "gibt es noch keine Verbindungen" })).toBeVisible();
  // Nor a forecast: the rating filters don't apply, so all tours show.
  // The rating columns stay, each cell saying why it is empty.
  await expect(page.getByRole("img", { name: "Keine Angabe", includeHidden: true }).first()).toBeAttached();
  await count(page, 4);
  await expect(page.getByRole("option", { name: "Reisezeit" })).toHaveCount(0);
});

/** The date `days` after today in Swiss time, YYYY-MM-DD. */
function inDays(days: number) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(new Date());
  const date = new Date(`${today}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

test("rates weather and conditions, and shows only good days by default", async ({ page, isMobile }) => {
  // The sample's day after tomorrow: storm at the Oberalp traverse, thin snow at Rügge Tälti.
  await page.goto(`/?date=${inDays(2)}`);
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

  const traverse = page.getByRole("row").filter({ hasText: "Maighels" });
  if (!isMobile) {
    await expect(page.getByRole("columnheader", { name: "Wetter" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Verhältnisse" })).toBeVisible();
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
  }
  await traverse.getByRole("button", { name: /Details zu/ }).click();
  const details = page.locator("[id^=tour-details-]").filter({ visible: true });
  // Waypoints and travel on every width: side by side on desktop, waypoints first on phones.
  const waypointsBox = await details.getByRole("heading", { name: "Wegpunkte" }).boundingBox();
  const travelBox = await details.getByRole("heading", { name: "Reise" }).boundingBox();
  expect(waypointsBox && travelBox).toBeTruthy();
  if (waypointsBox && travelBox) {
    if (isMobile) {
      expect(waypointsBox.y).toBeLessThan(travelBox.y);
    } else {
      expect(waypointsBox.x).toBeLessThan(travelBox.x);
      expect(waypointsBox.y).toBe(travelBox.y);
    }
  }
  await expect(details.locator("summary")).toHaveCount(0);
  // The ratings only on phones, where the row has no rating cells: values like the route type, above the waypoints.
  const weatherValue = details.locator("dt", { hasText: /^Wetter$/ }).locator("+ dd");
  await expect(weatherValue).toBeVisible({ visible: isMobile });
  if (isMobile) {
    await expect(weatherValue).toContainText(/Schlecht\s*Böen 78 km\/h/);
    await expect(details.locator("dt", { hasText: /^Verhältnisse$/ })).toBeVisible();
    const ratingBox = await weatherValue.boundingBox();
    expect(ratingBox && waypointsBox && ratingBox.y < waypointsBox.y).toBe(true);
  }
  // The weather for the morning and the afternoon and the snow at each waypoint, in one table.
  const table = details.getByRole("table").filter({ visible: true });
  await expect(table).toHaveCount(1);
  await expect(table.getByRole("columnheader", { name: "Böen in km/h" }).first()).toBeVisible();
  // The stormy gust is marked poor and read out; the reason is in the rating's note only.
  const poorGust = table.getByRole("cell", { name: "78 (Schlecht)" }).first();
  await expect(poorGust).toBeVisible();
  await expect(poorGust).not.toHaveAttribute("title");
  await expect(table.getByRole("button")).toHaveCount(0);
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
  await expect(table.getByRole("link", { name: /^Prognose Andermatt/ }).first()).toHaveAttribute(
    "href",
    "https://www.meteoschweiz.admin.ch/lokalprognose/andermatt/6490.html",
  );
  // When the forecast was made, once, without a link. The sample has no avalanche bulletin past tomorrow.
  const source = details.getByText(/^Prognose MeteoSwiss vom \d/);
  await expect(source).toHaveCount(1);
  await expect(source.getByRole("link")).toHaveCount(0);
  await expect(details).toContainText("Kein Lawinenbulletin");
  await expect(table.getByRole("link", { name: /^Lawinenbulletin/ })).toHaveCount(0);
  // Measured snow, under the nearest waypoint: Andermatt has SLF's observer station, named and linked to
  // its values on White Risk.
  await expect(table).toContainText(/\d+ cm auf [\d'’]+ m, [\d.]+ km entfernt/);
  await expect(table.getByRole("link", { name: /^Schneestation Andermatt/ })).toHaveAttribute(
    "href",
    "https://whiterisk.ch/de/conditions/measurements/station/BEOB/2AN0",
  );
});

test("shows the recent reports of a tour, each linked to Camptocamp", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Details zu .*Uf der Flue.* anzeigen/ }).click();
  const details = page.locator("[id^=tour-details-]").filter({ visible: true });
  await expect(details.getByRole("heading", { name: "Camptocamp-Berichte" })).toBeVisible();
  // The sample's two outings, two and five days ago: newest first, with the reporter's rating and snow line.
  const items = details.getByRole("listitem").filter({ hasText: "Verhältnisse:" });
  await expect(items).toHaveCount(2);
  await expect(items.first()).toContainText(/Verhältnisse: gut · Schnee ab 1.530 m/);
  await expect(items.nth(1)).toContainText(/Verhältnisse: mittel · Schnee ab 1.265 m/);
  await expect(items.first().getByRole("link", { name: /^Bericht vom .+ auf Camptocamp/ })).toHaveAttribute(
    "href",
    "https://www.camptocamp.org/outings/1864292",
  );
  await expect(details.getByText(/Bewertet von den Verfassenden/)).toHaveCount(0);
});

test("shows a tour's last report when none is recent, and says when there is none", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Details zu .*Maighels.* anzeigen/ }).click();
  const details = page.locator("[id^=tour-details-]").filter({ visible: true });
  await expect(details.getByRole("link", { name: "Bericht vom Sa., 2.3.2019 auf Camptocamp" })).toBeVisible();
  // How it was years ago says nothing about today.
  await expect(details.getByText(/Verhältnisse nicht bewertet|Verhältnisse: /)).toHaveCount(0);
  await page.goto("/");
  await page.getByRole("button", { name: /Details zu .*Rügge Tälti anzeigen/ }).click();
  await expect(details.getByText("Noch kein Bericht.")).toBeVisible();
});

test("keeps a URL that spells out default filters, so an open tour stays open", async ({ page }) => {
  // Tomorrow is the default date and 8 h the default travel limit: the same search as "/".
  const url = `/?date=${inDays(1)}&activity=ski-tour&travel-max=8`;
  await page.goto(url);
  const open = page.getByRole("button", { name: /Details zu .*Maighels.* anzeigen/ });
  await open.click();
  await expect(page.getByRole("button", { name: /Details zu .*Maighels.* ausblenden/ })).toBeVisible();
  // The filters apply a change after a 300 ms pause; give a rewrite time to happen.
  await page.waitForTimeout(1000);
  expect(new URL(page.url()).search).toBe(url.slice(1));
  await expect(page.getByRole("button", { name: /Details zu .*Maighels.* ausblenden/ })).toBeVisible();
});

test("shows the avalanche danger at each waypoint, with a link to SLF's bulletin", async ({ page }) => {
  // The sample's tomorrow, the default date, has a bulletin: Nördliche Urseren at the Oberalp pass, Südliches
  // Tavetsch further up. "/" and not "?date=…": the filters drop a default date from the URL, which re-renders the page.
  await page.goto("/");
  await page.getByRole("button", { name: /Details zu .*Maighels.* anzeigen/ }).click();
  const details = page.locator("[id^=tour-details-]").filter({ visible: true });
  const table = details.getByRole("table").filter({ visible: true });
  await expect(table.getByRole("columnheader", { name: "Lawinengefahr (Stufe)" })).toBeVisible();
  // Each waypoint links its warning region's bulletin, a PDF from SLF.
  await expect(table.getByRole("link", { name: /^Lawinenbulletin Nördliche Urseren \(PDF\)/ }).first()).toHaveAttribute(
    "href",
    "https://aws.slf.ch/api/bulletin/document/regional/de/2223",
  );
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
  await expect(dialog).toContainText(
    "Wie lange du für Hin- und Rückfahrt mit dem ÖV zusammen höchstens unterwegs sein willst.",
  );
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
  await page.goto("/?activity=ski-tour&hoursMax=6&buffer=0&leave=07%3A00&home=21%3A00");
  await count(page, 4);
});

test("shows what is set in Erweiterte Filter as removable chips", async ({ page }) => {
  await page.goto("/?activity=ski-tour&ascent-max=1100&type=traverse");
  // Open because something is set; screen readers hear the count.
  await expect(page.getByText(/Erweiterte Filter.*2 gesetzt/)).toBeVisible();
  await count(page, 1);
  await page.getByRole("button", { name: "Überschreitung entfernen" }).click();
  await expect(page).not.toHaveURL(/type=/);
  await expect(page).toHaveURL(/ascent-max=1100/);
});

test("filter chips are high and wide enough for a thumb on phones", async ({ page, isMobile }) => {
  await page.goto("/?weather=any");
  const chips = [
    page.locator("label").filter({ hasText: /^Skitour$/ }),
    page.getByRole("button", { name: "Wetter: Beliebig entfernen" }),
  ];
  for (const chip of chips) {
    const box = await chip.boundingBox();
    expect(Math.round(box?.height ?? 0)).toBe(isMobile ? 32 : 26);
  }
  const slim = await page.locator("label:visible").filter({ hasText: /^L$/ }).boundingBox();
  expect((slim?.width ?? 0) >= 32).toBe(isMobile);
});

test("filters by route type", async ({ page }) => {
  await page.goto("/");
  await advanced(page);
  await page.locator("label", { has: page.getByRole("checkbox", { name: "Überschreitung" }) }).click();
  await expect(page).toHaveURL(/type=traverse/);
  await count(page, 1);
});

test("filters by ascent with the slider", async ({ page }) => {
  await page.goto("/");
  await advanced(page);
  await page.getByRole("slider", { name: "Aufstieg bis" }).fill("1100");
  await expect(page).toHaveURL(/ascent-max=1100/);
  await count(page, 3);
  await expect(page.getByRole("button", { name: /Aufstieg: Bis 1.100 m entfernen/ })).toBeVisible();
});

test("shows only tours with a recent report when asked", async ({ page }) => {
  await page.goto("/");
  await count(page, 4);
  await advanced(page);
  const reports = page.getByRole("switch", { name: "Nur Touren mit Bericht der letzten 14 Tage" });
  await expect(reports).toHaveAttribute("aria-checked", "false");
  await reports.click();
  await expect(reports).toHaveAttribute("aria-checked", "true");
  await expect(page).toHaveURL(/reports=recent/);
  // In the sample only the tour from Lauenen has reports.
  await count(page, 1);
  expect(await titles(page)).toEqual([expect.stringContaining("Uf der Flue")]);
  await page.getByRole("button", { name: "Nur Touren mit Bericht der letzten 14 Tage entfernen" }).click();
  await expect(page).not.toHaveURL(/reports=/);
  await count(page, 4);
});

test("has a chip for tours without a grade", async ({ page }) => {
  await page.goto("/?grade=L&grade=WS&grade=ZS&grade=S&grade=SS&grade=AS&grade=EX");
  await count(page, 3, 4);
  await page.getByRole("group", { name: "Schwierigkeit" }).getByText("Unbekannt", { exact: true }).click();
  await expect(page).toHaveURL(/grade=unknown/);
  await count(page, 4);
});

test("lists day tours by public transport until other kinds are chosen", async ({ page }) => {
  await page.goto("/?activity=snowshoe-tour&weather=any&conditions=any");
  await count(page, 4, 5);
  await advanced(page);
  await page.getByText("Ohne ÖV oder unbekannt", { exact: true }).click();
  await expect(page).toHaveURL(/kind=day&kind=other/);
  await count(page, 5, 5);
  await page.getByRole("button", { name: /^Tour: .* entfernen$/ }).click();
  await expect(page).not.toHaveURL(/kind=/);
  await count(page, 4, 5);
});

test("the data check opens the filters set by default", async ({ page }) => {
  await page.goto("/?activity=snowshoe-tour");
  await advanced(page);
  await page.getByText("Haltestelle fehlt", { exact: true }).click();
  await expect(page).toHaveURL(/kind=all&days=all&check=stop&weather=any&conditions=any/);
  await count(page, 1, 5);
  expect(await titles(page)).toEqual([expect.stringContaining("Les Diablerets")]);
});

test("lists a snowshoe tour of swisstopo and the SAC, linked to the SAC's route portal", async ({ page }) => {
  // WT3- belongs to WT3.
  await page.goto("/?activity=snowshoe-tour&grade=WT3");
  const tour = page.getByRole("link", { name: /Crête du Moléson: Von Les Rosalys auf SAC-Tourenportal/ });
  await expect(tour).toHaveAttribute(
    "href",
    "https://www.sac-cas.ch/de/huetten-und-touren/sac-tourenportal/9172/schneeschuhtouren/4775",
  );
});

test("opens a variant within the details, and on the map only by its own link", async ({ page }) => {
  await page.goto("/?activity=snowshoe-tour&grade=WT3&weather=any&conditions=any");
  await page.getByRole("button", { name: /Details zu .*Von Les Rosalys anzeigen/ }).click();
  const details = page.locator("[id^=tour-details-]").filter({ visible: true });
  const variant = details.getByRole("button", { name: /^Variante/ });
  await variant.press("Enter");
  await expect(variant).toHaveAttribute("aria-expanded", "true");
  await expect(details.getByRole("link", { name: /^Crête du Moléson: Variante/ })).toBeVisible();
  // The tour's own waypoints stay, with the variant's below.
  await expect(details.getByRole("heading", { name: "Wegpunkte" })).toHaveCount(2);
  await expect(page).not.toHaveURL(/view=map/);
  // The first link is the tour's own, the second the variant's.
  await expect(details.getByRole("link", { name: "Auf Karte anzeigen" })).toHaveCount(2);
  await details.getByRole("link", { name: "Auf Karte anzeigen" }).last().click();
  await expect(page).toHaveURL(/view=map&tour=\d+/);
});

test("opens a tour on the map from its details, and goes back to the list", async ({ page }) => {
  await page.goto("/?activity=snowshoe-tour&grade=WT3&weather=any&conditions=any");
  await page.getByRole("button", { name: /Details zu .*Von Les Rosalys anzeigen/ }).click();
  const details = page.locator("[id^=tour-details-]").filter({ visible: true });
  await details.getByRole("link", { name: "Auf Karte anzeigen" }).click();
  await expect(page).toHaveURL(/view=map&tour=\d+/);
  await expect(
    page.getByRole("link", { name: /Crête du Moléson: Von Les Rosalys auf SAC-Tourenportal/ }),
  ).toBeVisible();
  await page.goBack();
  await expect(page).not.toHaveURL(/view=map/);
  await expect(page.getByRole("button", { name: /Details zu .*Von Les Rosalys/ })).toBeVisible();
});

test("filters snowshoe tours by grade chips", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Schneeschuhtour", { exact: true }).click();
  await expect(page.locator("#filter-grade-skitouring")).toBeHidden();
  await page.getByText("WT1", { exact: true }).click();
  await expect(page).toHaveURL(/activity=snowshoe-tour&grade=WT1/);
  await count(page, 1, 5);
});

test("shows the grade chips of each tour type, with and without JavaScript", async ({ page, browser }) => {
  await page.goto("/");
  // An activity with an underscore: Tailwind would read it as a space in the selector.
  await page.getByText("Klettern", { exact: true }).click();
  await expect(page).toHaveURL(/activity=climbing/);
  await expect(page.locator("#filter-grade-rock_climbing")).toBeVisible();
  await expect(page.locator("#filter-grade-skitouring")).toBeHidden();

  const noScript = await browser.newContext({ javaScriptEnabled: false });
  const plain = await noScript.newPage();
  await plain.goto("/?activity=ice-climbing");
  await expect(plain.locator("#filter-grade-ice_climbing")).toBeVisible();
  await expect(plain.locator("#filter-grade-skitouring")).toBeHidden();
  await noScript.close();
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
  await page.goto("/");
  await page.getByRole("link", { name: "Datenschutz" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Datenschutzerklärung" })).toBeVisible();
  await page.getByRole("link", { name: "Impressum" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Impressum" })).toBeVisible();
  await page.getByRole("link", { name: "Zurück zu Gipfelfenster" }).click();
  await count(page, 4);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("filters with the apply button", async ({ page }) => {
    await page.goto("/");
    await page.getByText("Schneeschuhtour", { exact: true }).click();
    await page.getByText("WT2", { exact: true }).click();
    await page.getByRole("button", { name: "Anwenden" }).click();
    await expect(page).toHaveURL(/grade=WT2/);
    await count(page, 1, 5);
  });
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
  const tourLinks = page.getByRole("link", { name: /auf (Camptocamp|SchweizMobil)/ });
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
  await page.goto("/");
  await count(page, 4);
  const traverse = page.getByRole("checkbox", { name: "Überschreitung" });
  await advanced(page);
  await page.getByText("Überschreitung", { exact: true }).first().click();
  await expect(page).toHaveURL(/type=traverse/);
  await count(page, 1);

  // Two moves with a pause between them, long enough for each to reach the URL.
  const slider = page.getByRole("slider", { name: "Reisezeit" });
  await slider.fill("6");
  await expect(page).toHaveURL(/travel-max=6/);
  await slider.fill("5");
  await expect(page).toHaveURL(/travel-max=5/);

  await page.goBack();
  await expect(page).not.toHaveURL(/travel-max/);
  await expect(page).toHaveURL(/type=traverse/);
  await expect(traverse).toBeChecked();
  await page.goBack();
  await expect(page).not.toHaveURL(/type=/);
  await expect(traverse).not.toBeChecked();
  await count(page, 4);
  // Going back adds no step of its own, so forward still works after the filters' pause.
  await page.waitForTimeout(600);
  await page.goForward();
  await expect(page).toHaveURL(/type=traverse/);
  await expect(traverse).toBeChecked();
  await count(page, 1);
});
