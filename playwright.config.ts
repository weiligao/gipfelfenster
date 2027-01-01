import { defineConfig, devices } from "@playwright/test";

const PORT = 3200;

/** The same database, with the user the site has on production: it can only read (`e2e/seed.ts` sets the password). */
function readOnly(address = ""): string {
  if (!address) {
    return "";
  }
  const url = new URL(address);
  url.username = "gipfelfenster_web";
  url.password = "e2e";
  return url.href;
}

/**
 * Browser tests (Playwright) against a production build, on desktop and phone.
 *
 * The app server runs without cache credentials and against a local database only
 * (`E2E_DATABASE_URL`), so tests never reach production data or third-party APIs. Its clock is set to the day the
 * sample was loaded for (`e2e/start.ts`), so a run may pass midnight. Pages that need data get fixtures.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "de-CH",
    timezoneId: "Europe/Zurich",
    trace: "retain-on-failure",
    // Claude Code's cloud sessions come with a Chromium that is rarely the build this Playwright
    // version looks for. CI and local runs use the matching one.
    launchOptions: process.env.CLAUDE_CODE_REMOTE ? { executablePath: "/opt/pw-browsers/chromium" } : {},
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    // Dark mode: the axe scans run again, so contrast is checked in both color schemes.
    {
      name: "dark-desktop",
      testMatch: /accessibility\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], colorScheme: "dark" },
    },
  ],
  webServer: {
    // The database gets the branch's migrations and today's sample first. The sample's versions never change, so cached
    // answers would outlive it.
    command: `npm run e2e:db && rm -rf .next/cache/fetch-cache && npm run build && npx tsx e2e/start.ts ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      // Values set here take precedence over .env.local, so no real credentials load.
      DATABASE_URL: readOnly(process.env.E2E_DATABASE_URL),
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
