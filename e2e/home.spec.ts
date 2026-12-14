import { expect, test, type Page } from "@playwright/test";

// The sample catalogue (npm run e2e:db): 4 ski tours (ascent 1250, 1100, 900 and 600 m,
// one without a grade) and 2 snowshoe tours (WT1, WT2), with hourly connections from
// Zürich HB for 14 days from today (Lauenen, the farthest, 250 minutes each way).

/** The count in the results header: "3 Touren passen". */
const count = (page: Page, shown: number) =>
  expect(page.getByText(`${shown} Touren passen`, { exact: true }).first()).toBeVisible();

/** Opens "Erweiterte Filter". */
const advanced = (page: Page) => page.getByText("Erweiterte Filter").click();

test("home page shows the name and the safety note", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Gipfelfenster" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Hinweis" })).toContainText(
    "Gipfelfenster macht nur Vorschläge, keine Sicherheitsbeurteilung.",
  );
});

test("lists ski tours with a link to Camptocamp", async ({ page }) => {
  await page.goto("/");
  await count(page, 4);
  const row = page.getByRole("row", { name: /Rügge Tälti/ });
  await expect(row).toContainText("WS+");
  await expect(row).not.toContainText("PD+");
  await expect(row.getByRole("img", { name: "Rundtour", includeHidden: true })).toHaveCount(1);
  await expect(row.getByRole("link", { name: /Rügge Tälti auf Camptocamp/ })).toHaveAttribute(
    "href",
    "https://www.camptocamp.org/routes/48889/de",
  );
});

test("shows tomorrow's day for each tour, sorted by travel time", async ({ page, isMobile }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Morgen", pressed: true })).toBeVisible();
  await expect(page.getByText("ab Zürich HB", { exact: true })).toBeVisible();
  const rows = page.getByRole("row", { name: /auf Camptocamp/ });
  // Färnigen is nearest (110 minutes), Lauenen farthest (250).
  await expect(rows.first()).toContainText("Färnigen");
  await expect(rows.last()).toContainText("Lauenen");
  if (!isMobile) {
    await expect(page.getByRole("columnheader", { name: /Dein Tag/ })).toBeVisible();
    await expect(page.getByRole("row", { name: /Rügge Tälti/ })).toContainText("06:30–");
  }
});

test("opens a tour's timeline with links to the SBB timetable", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Details zu .*Rügge Tälti anzeigen/ }).click();
  const timeline = page.getByRole("list", { name: "Ablauf" });
  await expect(timeline).toContainText("Abfahrt Zürich HB 06:30 → an Gruebe 09:00");
  await expect(timeline).toContainText("Start 09:10");
  await expect(timeline).toContainText("Rückfahrt Gruebe");
  await expect(timeline).toContainText("weitere heute");
  const sbb = page.getByRole("link", { name: /SBB Hinfahrt/ });
  await expect(sbb).toHaveAttribute("href", /^https:\/\/www\.sbb\.ch\/de\?stops=.*8501001.*time=%2206%3A30%22/);
});

test("limits the travel time there and back", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("slider", { name: "Reisezeit bis" }).fill("6");
  await expect(page).toHaveURL(/travelMax=6/);
  await count(page, 3);
  await expect(page.getByRole("row", { name: /auf Camptocamp/ }).filter({ hasText: "Lauenen" })).toHaveCount(0);
});

test("sorts by name", async ({ page }) => {
  await page.goto("/");
  await page.locator("label", { has: page.getByRole("radio", { name: "Name" }) }).click();
  await expect(page).toHaveURL(/sort=name/);
  const titles = await page.getByRole("link", { name: /auf Camptocamp/ }).allTextContents();
  expect(titles).toEqual([...titles].sort((a, b) => a.localeCompare(b, "de")));
});

test("says when there are no connections for a day yet", async ({ page }) => {
  await page.goto("/?date=2099-01-01");
  await expect(page.getByRole("status")).toContainText("gibt es noch keine Verbindungen");
  await expect(page.getByText("4 von 4 Touren angezeigt", { exact: true }).first()).toBeVisible();
});

test("remembers the filters but not the day", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("slider", { name: "Reisezeit bis" }).fill("6");
  await expect(page).toHaveURL(/travelMax=6/);
  await page.getByRole("combobox", { name: "Tag" }).selectOption({ index: 3 });
  await expect(page).toHaveURL(/date=/);
  await page.goto("/");
  await expect(page).toHaveURL(/travelMax=6/);
  await expect(page).not.toHaveURL(/date=/);
});

test("shows what is set in Erweiterte Filter as removable chips", async ({ page }) => {
  await page.goto("/?activity=skitouring&ascentMax=1100&home=21%3A00");
  // Open because something is set; screen readers hear the count.
  await expect(page.getByText(/Erweiterte Filter.*2 gesetzt/)).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Zuhause bis" })).toHaveValue("21:00");
  await page.getByRole("button", { name: /Zuhause bis 21:00 entfernen/ }).click();
  await expect(page).not.toHaveURL(/home=/);
  await expect(page).toHaveURL(/ascentMax=1100/);
});

test("filters by ascent with the slider", async ({ page }) => {
  await page.goto("/");
  await advanced(page);
  await page.getByRole("slider", { name: "Aufstieg bis" }).fill("1100");
  await expect(page).toHaveURL(/ascentMax=1100/);
  await count(page, 3);
  // In the slider's summary, and in the chip that removes the filter.
  await expect(
    page.getByText("bis 1'100 m", { exact: true }).or(page.getByText("bis 1’100 m", { exact: true })),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /Aufstieg bis 1.100 m entfernen/ })).toBeVisible();
});

test("filters snowshoe tours by grade chips", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Schneeschuhtour", { exact: true }).click();
  await expect(page.getByText("WS", { exact: true })).toBeHidden();
  await page.getByText("WT1", { exact: true }).click();
  await expect(page).toHaveURL(/activity=snowshoeing&snowshoeGrade=WT1/);
  await count(page, 1);
});

test("explains the duration and the buffer next to their filters", async ({ page }) => {
  await page.goto("/");
  await advanced(page);
  const note = page.locator("#duration-note");
  await expect(note).toBeHidden();
  await page.getByRole("button", { name: "So wird die Dauer berechnet" }).click();
  await expect(note).toBeVisible();
  await expect(note.getByRole("link", { name: /Munter-Formel/ })).toHaveAttribute("href", /expedtribe\.com/);
  await page.keyboard.press("Escape");
  await expect(note).toBeHidden();
  await page.getByRole("button", { name: "Was ist der Puffer?" }).click();
  await expect(page.locator("#buffer-note")).toContainText("Zuschlag auf die berechnete Gehzeit");
});

test("changes the buffer", async ({ page }) => {
  await page.goto("/");
  await advanced(page);
  await page.locator("label", { has: page.getByRole("radio", { name: "0 %", exact: true }) }).click();
  await expect(page).toHaveURL(/buffer=0/);
  // 326 min moving time, rounded up to the half hour.
  await expect(page.getByRole("row", { name: /Rügge Tälti/ })).toContainText("5.5 h");
});

test("says when no tour fits", async ({ page }) => {
  await page.goto("/?activity=skitouring&ascentMax=100&unknown=hide");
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
    await expect(page).toHaveURL(/snowshoeGrade=WT2/);
    await count(page, 1);
  });
});
