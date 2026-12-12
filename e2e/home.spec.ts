import { expect, test } from "@playwright/test";

test("home page shows the name and the safety note", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Gipfelfenster" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Hinweis" })).toContainText("keine Sicherheitsbeurteilung");
});
