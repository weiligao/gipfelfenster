import { expect, test } from "./fixtures";

test("a tour type's page leads from the footer into the search, with as many tours as it counts", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Tourenarten" }).getByRole("link", { name: "Skitouren" }).click();
  await expect(page).toHaveURL("/tours/ski-tours");
  await expect(page.getByRole("heading", { level: 1, name: "Skitouren in der Schweiz mit dem ÖV" })).toBeVisible();

  // Thunderstorms don't count on winter tours.
  const checks = page.getByRole("region", { name: "Was du zu jeder Tour siehst" });
  await expect(checks.getByRole("link", { name: "Lawinengefahr" })).toBeVisible();
  await expect(checks.getByRole("link", { name: "Gewitter" })).toHaveCount(0);

  const grade = page.getByRole("region", { name: "Touren nach Schwierigkeit" }).getByRole("link").first();
  const count = /(\d+) Tour/.exec((await grade.textContent()) ?? "")?.[1];
  expect(Number(count)).toBeGreaterThan(0);
  await page.evaluate(() => localStorage.setItem("filters", "travel-max=3"));
  await grade.click();
  await expect(page).toHaveURL(/activity=ski-tour&grade-/);
  await expect(page.getByText(new RegExp(`^${count} von \\d+ Touren angezeigt$`)).first()).toBeAttached();
  // The visitor's own filters stay.
  expect(await page.evaluate(() => localStorage.getItem("filters"))).toBe("travel-max=3");
});

test("is for search engines: its own title, description and address in each language", async ({ page }) => {
  await page.goto("/fr/tours/cycling-tours");
  await expect(page).toHaveTitle("Tours à vélo en Suisse en transports publics — Gipfelfenster");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /^Les itinéraires balisés/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/fr\/tours\/cycling-tours$/);
  await expect(page.locator('link[rel="alternate"][hreflang="de-CH"]')).toHaveAttribute(
    "href",
    /[^r]\/tours\/cycling-tours$/,
  );
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /^index/);
});

test("an unknown tour type isn't found", async ({ page }) => {
  const response = await page.goto("/tours/ski-tour");
  expect(response?.status()).toBe(404);
});
