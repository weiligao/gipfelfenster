import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/** Holds back the server's answers for `path` until the function returned is called. */
async function hold(page: Page, path: string) {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route(
    (url) => url.pathname === path,
    async (route) => {
      await released;
      await route.continue();
    },
  );
  return release;
}

const bar = (page: Page) => page.getByRole("progressbar", { name: "Lädt…" });

test("a click in the header shows at once that the page loads, until it is there", async ({ page }) => {
  await page.goto("/mcp");
  const release = await hold(page, "/");
  await page.getByRole("banner").getByRole("link", { name: "Gipfelfenster" }).click();
  await expect(bar(page)).toBeVisible();
  await expect(page).toHaveURL("/mcp");
  release();
  await expect(page).toHaveURL("/");
  await expect(bar(page)).toHaveCount(0);
});

test("so does another language, also after the menu has closed", async ({ page }) => {
  await page.goto("/mcp");
  // An answer without a page leaves the visitor on this one: Playwright can't look at a page that waits for the next.
  await page.route(
    (url) => url.pathname === "/en/mcp",
    (route) => route.fulfill({ status: 204 }),
  );
  const english = page.getByRole("banner").getByRole("link", { name: "English" });
  await page.getByRole("banner").getByText("Sprache: Deutsch").click();
  await english.click();
  await expect(english).toBeHidden();
  await expect(bar(page)).toBeVisible();
});
