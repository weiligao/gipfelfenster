import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/** Which pages the links on a page load ahead. */
async function loadedAhead(page: Page, path: string): Promise<string[]> {
  const paths: string[] = [];
  page.on("request", (request) => {
    if (request.headers()["next-router-prefetch"]) {
      paths.push(new URL(request.url()).pathname);
    }
  });
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  return paths;
}

// On Vercel, loading "/" ahead never ends (ARCHITECTURE "Languages").
for (const path of ["/legal", "/tours/ski-tours"]) {
  test(`${path} doesn't load the home page ahead`, async ({ page }) => {
    const paths = await loadedAhead(page, path);
    expect(paths).toContain("/login");
    expect(paths).not.toContain("/");
  });
}
