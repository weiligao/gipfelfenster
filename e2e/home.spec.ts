import { expect, test, type Page } from "@playwright/test";

// The sample catalogue (npm run e2e:db): 4 ski tours (ascent 1250, 1100, 900 and 600 m,
// one without a grade) and 2 snowshoe tours (WT1, WT2).

/** The count in the results header: "3 von 4 Touren angezeigt". */
const count = (page: Page, shown: number, total: number) =>
  expect(page.getByTitle(`${shown} von ${total} Touren angezeigt`)).toBeVisible();

test("home page shows the name and the safety note", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Gipfelfenster" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Hinweis" })).toContainText("keine Sicherheitsbeurteilung");
});

test("lists ski tours with a link to Camptocamp", async ({ page }) => {
  await page.goto("/");
  await count(page, 4, 4);
  await expect(page.getByText("Katalog vom 14.12.2026")).toBeVisible();
  const row = page.getByRole("row", { name: /Rügge Tälti/ });
  await expect(row).toContainText("WS+");
  await expect(row).not.toContainText("PD+");
  await expect(row.getByRole("img", { name: "Rundtour", includeHidden: true })).toHaveCount(1);
  await expect(row.getByRole("link", { name: /Rügge Tälti auf Camptocamp/ })).toHaveAttribute(
    "href",
    "https://www.camptocamp.org/routes/48889/de",
  );
});

test("shows a tour's details with the chevron on narrow screens", async ({ page, isMobile }) => {
  test.skip(!isMobile, "From lg up every column is visible");
  await page.goto("/");
  const toggle = page.getByRole("button", { name: /Details zu Landvogtehore .* anzeigen/ });
  await expect(page.getByText("1'250 m").or(page.getByText("1’250 m")).first()).toBeHidden();
  await toggle.click();
  await expect(page.getByRole("button", { name: /Details zu Landvogtehore .* ausblenden/ })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(page.getByRole("definition").filter({ hasText: "Rundtour" }).first()).toBeVisible();
});

test("collapses the filters and counts the active ones", async ({ page }) => {
  await page.goto("/?activity=skitouring&skiGrade=L&skiGrade=WS");
  // The badge's digit is hidden from screen readers; they hear "(2 aktiv)".
  const toggle = page.getByRole("button", { name: "Filter (2 aktiv)", exact: true });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("form", { name: "Filter" })).toBeHidden();
});

test("filters by ascent with the slider", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("slider", { name: "Aufstieg bis" }).fill("1100");
  await expect(page).toHaveURL(/ascentMax=1100/);
  await count(page, 3, 4);
  await expect(page.getByText("bis 1'100 m").or(page.getByText("bis 1’100 m"))).toBeVisible();
});

test("filters snowshoe tours by grade chips", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Schneeschuhtour", { exact: true }).click();
  await expect(page.getByText("WS", { exact: true })).toBeHidden();
  await page.getByText("WT1", { exact: true }).click();
  await expect(page).toHaveURL(/activity=snowshoeing&snowshoeGrade=WT1/);
  await count(page, 1, 2);
});

test("explains the duration and the buffer next to their filters", async ({ page }) => {
  await page.goto("/");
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
  await count(page, 4, 4);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("filters with the apply button", async ({ page }) => {
    await page.goto("/");
    await page.getByText("Schneeschuhtour", { exact: true }).click();
    await page.getByText("WT2", { exact: true }).click();
    await page.getByRole("button", { name: "Anwenden" }).click();
    await expect(page).toHaveURL(/snowshoeGrade=WT2/);
    await count(page, 1, 2);
  });
});
