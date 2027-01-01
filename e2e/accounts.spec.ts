import AxeBuilder from "@axe-core/playwright";
import type { CDPSession, Page } from "@playwright/test";
import { expect, test } from "./fixtures";

// Accounts, sessions and passkeys are really stored, in a fake Redis (e2e/start.ts). Passkeys come from
// Chromium's virtual authenticator, which answers WebAuthn prompts without a dialog.

/** A platform authenticator (like Touch ID) that approves every prompt. */
async function addAuthenticator(page: Page): Promise<{ cdp: CDPSession; authenticatorId: string }> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  return { cdp, authenticatorId };
}

const header = (page: Page) => page.getByRole("banner");
/** Only there when signed in. */
const accountMenu = (page: Page) =>
  header(page)
    .locator("summary")
    .filter({ hasText: /^(Konto|Account)$/ });

async function createAccount(page: Page, next = "/mcp") {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByRole("button", { name: "Konto mit Passkey erstellen" }).click();
  await expect(page).toHaveURL(next);
  await expect(accountMenu(page)).toBeVisible();
}

test("creates an account with a passkey, signs out, and signs in again", async ({ page }) => {
  await addAuthenticator(page);
  await createAccount(page, "/en/mcp");

  await page.goto("/account");
  await expect(page.getByRole("listitem").filter({ hasText: /^Passkey vom / })).toHaveCount(1);
  await expect(page.getByText("Dein Konto ist nicht mit Google verknüpft.")).toBeVisible();

  await page.getByRole("button", { name: "Abmelden" }).click();
  await expect(page).toHaveURL("/");
  await expect(header(page).getByRole("link", { name: "Anmelden" })).toBeVisible();

  await page.goto("/login?next=/mcp");
  await page.getByRole("button", { name: "Mit Passkey anmelden" }).click();
  await expect(page).toHaveURL("/mcp");
  await expect(accountMenu(page)).toBeVisible();
});

test("signing in with Google asks Google for the account ID only", async ({ page, baseURL }) => {
  await page.goto("/login?next=/mcp&favorite=12");
  const href = await page.getByRole("link", { name: "Mit Google anmelden" }).getAttribute("href");
  expect(href).toBe("/api/auth/google?next=%2Fmcp&favorite=12");

  // Read the redirect without following it, so the test never contacts Google.
  const response = await page.request.get(href ?? "", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  const url = new URL(response.headers().location ?? "");
  expect(url.origin).toBe("https://accounts.google.com");
  expect(url.searchParams.get("scope")).toBe("openid");
  expect(url.searchParams.get("redirect_uri")).toBe(`${baseURL}/api/auth/google/callback`);
});

test("a Google callback that doesn't match the flow ends on the sign-in page with a message", async ({ page }) => {
  await page.goto("/api/auth/google/callback?code=x&state=forged");
  await expect(page).toHaveURL("/login?error=google");
  const error = page.getByRole("main").getByRole("alert");
  await expect(error).toHaveText("Die Anmeldung mit Google hat nicht funktioniert. Versuche es noch einmal.");

  // Also when it was to link Google to an account that is signed in.
  await addAuthenticator(page);
  await createAccount(page);
  await page.goto("/login?error=google_in_use");
  await expect(error).toContainText("gehört bereits zu einem anderen Gipfelfenster-Konto");
  await expect(page.getByText("Du bist angemeldet.")).toBeVisible();
});

test("adds a passkey on another device, and keeps the last one", async ({ page }) => {
  const first = await addAuthenticator(page);
  await createAccount(page);
  await page.goto("/account");
  const passkeys = page.getByRole("listitem").filter({ hasText: /^Passkey vom / });

  // The only method can't be removed.
  await expect(page.getByRole("button", { name: /^Passkey vom .* entfernen$/ })).toHaveCount(0);

  // This device already has one.
  await page.getByRole("button", { name: "Passkey auf diesem Gerät hinzufügen" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Auf diesem Gerät gibt es bereits einen Passkey für dein Konto.",
  );

  // Another device: the first authenticator is gone, a new one answers.
  await first.cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId: first.authenticatorId });
  await addAuthenticator(page);
  await page.getByRole("button", { name: "Passkey auf diesem Gerät hinzufügen" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Passkey hinzugefügt." })).toBeVisible();
  await expect(passkeys).toHaveCount(2);

  await page
    .getByRole("button", { name: /^Passkey vom .* entfernen$/ })
    .first()
    .click();
  await expect(page.getByRole("status").filter({ hasText: "Passkey entfernt." })).toBeVisible();
  await expect(passkeys).toHaveCount(1);
  await expect(page.getByRole("button", { name: /^Passkey vom .* entfernen$/ })).toHaveCount(0);
});

test("deletes the account after confirming, so its passkey no longer signs in", async ({ page }) => {
  await addAuthenticator(page);
  await createAccount(page);
  await page.goto("/account");

  await page.getByRole("button", { name: "Konto löschen" }).click();
  await page.getByRole("button", { name: "Abbrechen" }).click();
  await page.getByRole("button", { name: "Konto löschen" }).click();
  await page.getByRole("button", { name: "Endgültig löschen" }).click();
  await expect(page).toHaveURL("/");
  await expect(header(page).getByRole("link", { name: "Anmelden" })).toBeVisible();

  await page.goto("/login");
  await page.getByRole("button", { name: "Mit Passkey anmelden" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Die Anmeldung hat nicht funktioniert. Versuche es noch einmal.",
  );
});

test("the account page sends signed-out visitors to sign in, and back after", async ({ page }) => {
  await page.goto("/en/account");
  await expect(page).toHaveURL("/en/login?next=%2Fen%2Faccount");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in");
});

test("refuses account changes sent from another site", async ({ request }) => {
  const response = await request.post("/api/auth/passkey/register/options", {
    headers: { origin: "https://evil.test" },
  });
  expect(response.status()).toBe(403);
});

test("the account page has no WCAG 2.2 AA violations detected by axe", async ({ page }) => {
  await addAuthenticator(page);
  await createAccount(page);
  await page.goto("/account");
  await expect(page.getByRole("button", { name: "Abmelden" })).toBeVisible();
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations.map((v) => `${v.id} (${v.impact}): ${v.help}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test.describe("favorites", () => {
  const star = (page: Page, tour: string) =>
    page.getByRole("main").getByRole("button", { name: new RegExp(`^Favorit: .*${tour}`) });
  /** Clicks a star once the page's scripts run: only then does the header have its account link. */
  async function clickStar(page: Page, tour: string) {
    await expect(header(page).getByRole("link", { name: /^(Favoriten|Anmelden)$/ })).toBeVisible();
    await star(page, tour).first().click();
  }
  const titles = (page: Page) => page.locator('tbody tr a[href*="/tour/"]').allTextContents();
  /** The favorites the server has, not only what the page shows. */
  const saved = async (page: Page) => {
    const response = await page.request.get("/api/favorites");
    return ((await response.json()) as { favorites: number[] }).favorites;
  };

  test("a star clicked signed out marks the tour after signing in", async ({ page }) => {
    await addAuthenticator(page);
    await page.goto("/?sort=name");
    await expect(star(page, "Rügge Tälti")).toHaveAttribute("aria-pressed", "false");
    await clickStar(page, "Rügge Tälti");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Anmelden");
    await page.getByRole("button", { name: "Konto mit Passkey erstellen" }).click();

    await expect(page).toHaveURL("/?sort=name");
    await expect(star(page, "Rügge Tälti")).toHaveAttribute("aria-pressed", "true");
    // It comes first, before those the order would put there.
    const [first, ...others] = await titles(page);
    expect(first).toContain("Rügge Tälti");
    expect(others.some((title) => title.localeCompare(first ?? "", "de") < 0)).toBe(true);
  });

  test("marks and unmarks a tour in the list and on its page, by keyboard too", async ({ page }) => {
    await addAuthenticator(page);
    await createAccount(page, "/?sort=name");
    await clickStar(page, "Rügge Tälti");
    await expect.poll(() => saved(page)).toHaveLength(1);

    await page.getByRole("link", { name: /Rügge Tälti/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Rügge Tälti");
    const own = star(page, "Rügge Tälti").and(page.getByTitle("Favorit")).filter({ visible: true }).first();
    await expect(own).toHaveAttribute("aria-pressed", "true");
    await own.focus();
    await page.keyboard.press("Enter");
    await expect(own).toHaveAttribute("aria-pressed", "false");
    await expect.poll(() => saved(page)).toEqual([]);
  });

  test("marks a favorite on the map, alone and in a group, and from its card", async ({ page }) => {
    // A tile's address is no data the test needs.
    await page.route("https://wmts.geo.admin.ch/**", (route) => route.abort());
    await addAuthenticator(page);
    await createAccount(page, "/?view=map&q=Rügge");
    await page.getByRole("button", { name: /Rügge Tälti.*, Bewertung: / }).click();
    const card = page.getByRole("region", { name: "Gewählte Tour" });
    await card.getByRole("button", { name: /^Favorit: / }).click();
    await expect(page.getByRole("button", { name: /Rügge Tälti.*, Bewertung: .*, Favorit$/ })).toBeVisible();
    await expect.poll(() => saved(page)).toHaveLength(1);

    await page.goto("/?view=map");
    await expect(page.getByRole("button", { name: /(, Favorit|, mit Favorit)$/ })).toHaveCount(1);
  });

  test("another account in the same browser has none of them", async ({ page }) => {
    await addAuthenticator(page);
    await createAccount(page, "/?sort=name");
    await clickStar(page, "Rügge Tälti");
    await expect.poll(() => saved(page)).toHaveLength(1);
    await accountMenu(page).click();
    await header(page).getByRole("button", { name: "Abmelden" }).click();
    await expect(header(page).getByRole("link", { name: "Anmelden" })).toBeVisible();
    await expect(star(page, "Rügge Tälti")).toHaveAttribute("aria-pressed", "false");

    // Without loading a page by its address in between, which would empty the browser's store anyway.
    await header(page).getByRole("link", { name: "Anmelden" }).click();
    await page.getByRole("button", { name: "Konto mit Passkey erstellen" }).click();
    await expect(accountMenu(page)).toBeVisible();
    await expect(star(page, "Rügge Tälti")).toHaveAttribute("aria-pressed", "false");
    await clickStar(page, "Rügge Tälti");
    await expect(star(page, "Rügge Tälti")).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => saved(page)).toHaveLength(1);
  });

  test("takes the mark back when it can't be saved", async ({ page }) => {
    await addAuthenticator(page);
    await createAccount(page, "/?sort=name");
    await page.route("**/api/favorites/*", (route) => route.fulfill({ status: 500, json: {} }));
    await clickStar(page, "Rügge Tälti");
    await expect(page.getByText("Der Favorit konnte nicht gespeichert werden.")).toBeVisible();
    await expect(star(page, "Rügge Tälti")).toHaveAttribute("aria-pressed", "false");
  });

  test("the favorites page has every day with a forecast, whatever the filters say", async ({ page }) => {
    await page.goto("/favorites");
    await expect(page).toHaveURL("/login?next=%2Ffavorites");
    await addAuthenticator(page);
    await page.getByRole("button", { name: "Konto mit Passkey erstellen" }).click();
    await expect(page).toHaveURL("/favorites");

    // Empty at first: the name search leads to a tour that the filters leave out.
    await page.getByRole("searchbox", { name: "Tour oder Ziel suchen" }).fill("Rügge");
    await page.getByRole("button", { name: "Suchen" }).click();
    await clickStar(page, "Rügge Tälti");
    await expect.poll(() => saved(page)).toHaveLength(1);
    await page.goto("/?activity=hike&weather=any&conditions=any&q=Rheinquelle");
    await clickStar(page, "");
    await expect.poll(() => saved(page)).toHaveLength(2);

    await header(page).getByRole("link", { name: "Favoriten" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Favoriten");
    const tours = page.getByRole("main").getByRole("heading", { level: 2 });
    await expect(tours).toHaveCount(2);
    // The ski tour has good days, the hike none.
    await expect(tours.first()).toContainText("Rügge Tälti");
    const days = page.getByRole("main").getByRole("link", { name: /, .*: .*Rügge Tälti/ });
    expect(await days.count()).toBeGreaterThan(3);
    await expect(days.first()).toHaveAccessibleName(/^Heute, .*: .*Rügge Tälti/);
    await expect(page.getByText("Reisezeit 5:00 h").first()).toBeVisible();
    await expect(page.getByText(/· Aufstieg 1'250\sm · Abstieg 1'250\sm$/)).toBeVisible();
    await expect(page.getByText("Lawinengefahr noch nicht bekannt").first()).toBeVisible();

    await expect(page).toHaveTitle(/Favoriten/);
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(violations.map((v) => `${v.id} (${v.impact}): ${v.help}`)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    // A day leads to the tour's page on it, and back here.
    await days.nth(1).click();
    await expect(page).toHaveURL(/\/tour\/\d+\?date=\d{4}-\d{2}-\d{2}$/);
    await page.getByRole("link", { name: "Zurück zu den Touren" }).click();
    await expect(page).toHaveURL("/favorites");

    // Removed, it goes at once, and a wrong click can be undone.
    await clickStar(page, "Rügge Tälti");
    await expect(tours).toHaveCount(1);
    await expect(page.locator("main li button:focus")).toHaveCount(1);
    await expect.poll(() => saved(page)).toHaveLength(1);
    const removed = page.getByRole("status").filter({ hasText: "aus den Favoriten entfernt." });
    await removed.getByRole("button", { name: "Rückgängig" }).click();
    await expect(tours).toHaveCount(2);
    await expect.poll(() => saved(page)).toHaveLength(2);

    // Without the last one, the page says that there are none.
    await clickStar(page, "Rügge Tälti");
    await expect(tours).toHaveCount(1);
    await clickStar(page, "");
    await expect(tours).toHaveCount(0);
    await expect(page.getByText("Du hast noch keine Favoriten.")).toBeVisible();
    await expect.poll(() => saved(page)).toEqual([]);
  });

  test("the favorites page starts from the station of the search", async ({ page }) => {
    await addAuthenticator(page);
    await createAccount(page, "/?sort=name&from=8509000");
    await clickStar(page, "Rügge Tälti");
    await expect.poll(() => saved(page)).toHaveLength(1);
    await page.goto("/favorites");
    await expect(page).toHaveURL("/favorites?from=8509000");
    await expect(page.getByText("Sortieren nach", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Name", exact: true }).click();
    await expect(page).toHaveURL("/favorites?sort=name&from=8509000");
  });

  // At 320 px the links have their own line.
  for (const width of [320, 360]) {
    test(`the header links of an account don't overlap the name on a phone ${width} px wide`, async ({ page }) => {
      await addAuthenticator(page);
      await createAccount(page);
      await page.setViewportSize({ width, height: 700 });
      for (const [path, favorites] of [
        ["/privacy", "Favoriten"],
        ["/fr/privacy", "Favoris"],
        ["/it/privacy", "Preferiti"],
        ["/en/privacy", "Favorites"],
      ] as const) {
        await page.goto(path);
        const link = header(page).getByRole("link", { name: favorites });
        await expect(link).toBeVisible();
        const name = await header(page)
          .getByRole("link", { name: /^Gipfelfenster/ })
          .boundingBox();
        const first = await link.boundingBox();
        if (!name || !first) {
          throw new Error("The name or the favorites link is not visible");
        }
        expect(first.x >= name.x + name.width || first.y >= name.y + name.height, path).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path).toBe(true);
      }
    });
  }

  test("has no tour that doesn't exist, and nothing without an account or from another site", async ({ page }) => {
    await page.goto("/mcp");
    const put = (id: number) =>
      page.evaluate(async (tour) => (await fetch(`/api/favorites/${tour}`, { method: "PUT" })).status, id);
    expect(await put(1)).toBe(401);
    await addAuthenticator(page);
    await createAccount(page);
    expect(await put(2_000_000_000)).toBe(404);
    const elsewhere = await page.request.put("/api/favorites/1", { headers: { origin: "https://evil.test" } });
    expect(elsewhere.status()).toBe(403);
  });

  test("the list with a favorite has no WCAG 2.2 AA violations detected by axe", async ({ page }) => {
    await addAuthenticator(page);
    await createAccount(page, "/?sort=name");
    await clickStar(page, "Rügge Tälti");
    await expect(star(page, "Rügge Tälti")).toHaveAttribute("aria-pressed", "true");
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(violations.map((v) => `${v.id} (${v.impact}): ${v.help}`)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});

test.describe("hidden tours", () => {
  const TOUR = "Rügge Tälti";
  const link = (page: Page) => page.locator("tbody").getByRole("link", { name: new RegExp(TOUR) });
  const notice = (page: Page) => page.getByRole("status").filter({ hasText: "» ausgeblendet" });
  /** In the row, or on phones in the values below the title. */
  async function hideButton(page: Page) {
    await expect(accountMenu(page)).toBeVisible();
    const open = page.getByRole("button", { name: new RegExp(`^Angaben zu .*${TOUR}.* anzeigen$`) });
    if (await open.isVisible()) {
      await open.click();
    }
    return page
      .getByRole("main")
      .getByRole("button", { name: new RegExp(`^Ausblenden: .*${TOUR}`) })
      .filter({ visible: true });
  }
  const saved = async (page: Page) => {
    const response = await page.request.get("/api/favorites");
    return ((await response.json()) as { hidden: number[] }).hidden;
  };
  const total = async (page: Page) =>
    Number(/\d+/.exec((await page.locator("table caption").textContent()) ?? "")?.[0]);

  test("hides a tour from the list by keyboard, undoes it, and shows it again from below the list", async ({
    page,
  }) => {
    await addAuthenticator(page);
    await createAccount(page, "/?sort=name");
    const before = await total(page);
    await (await hideButton(page)).focus();
    await page.keyboard.press("Enter");
    await expect(link(page)).toHaveCount(0);
    // The focus stays in the list.
    await expect(page.locator("tbody a:focus")).toHaveCount(1);
    await expect.poll(() => total(page)).toBe(before - 1);

    await notice(page).getByRole("button", { name: "Rückgängig" }).click();
    await expect(link(page)).toHaveCount(1);
    await expect.poll(() => saved(page)).toEqual([]);
    await expect.poll(() => total(page)).toBe(before);

    await (await hideButton(page)).click();
    await expect.poll(() => saved(page)).toHaveLength(1);
    await page.reload();
    await expect(link(page)).toHaveCount(0);
    await page.getByText("1 ausgeblendete Tour", { exact: true }).click();
    await page.getByRole("button", { name: /^Wieder anzeigen: / }).click();
    await expect(link(page)).toHaveCount(1);
    await expect.poll(() => saved(page)).toEqual([]);
  });

  test("a search by name still finds a hidden tour, the map only then, and their page lists it", async ({ page }) => {
    await page.route("https://wmts.geo.admin.ch/**", (route) => route.abort());
    await addAuthenticator(page);
    await createAccount(page, "/?view=map&q=Rügge");
    const marker = page.getByRole("button", { name: /Rügge Tälti.*, Bewertung: / });
    await marker.click();
    await page
      .getByRole("region", { name: "Gewählte Tour" })
      .getByRole("button", { name: /^Ausblenden: / })
      .click();
    await expect.poll(() => saved(page)).toHaveLength(1);

    await page.goto("/?q=Rügge");
    await expect(link(page)).toHaveCount(1);
    await expect(page.locator("tbody").getByText("Ausgeblendet", { exact: true })).toBeVisible();

    await accountMenu(page).click();
    await header(page).getByRole("link", { name: "Ausgeblendete Touren" }).click();
    await expect(page).toHaveURL("/hidden");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ausgeblendete Touren");
    await expect(page).toHaveTitle(/Ausgeblendete Touren/);
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(violations.map((v) => `${v.id} (${v.impact}): ${v.help}`)).toEqual([]);
    await page.getByRole("button", { name: /^Wieder anzeigen: .*Rügge Tälti/ }).click();
    await expect(page.getByText("Du hast keine Touren ausgeblendet.")).toBeVisible();
    await expect.poll(() => saved(page)).toEqual([]);
  });

  test("hiding a favorite takes its star, and undoing gives it back", async ({ page }) => {
    await addAuthenticator(page);
    await createAccount(page, "/?sort=name");
    const star = page.getByRole("main").getByRole("button", { name: new RegExp(`^Favorit: .*${TOUR}`) });
    await expect(accountMenu(page)).toBeVisible();
    await star.first().click();
    await expect(star.first()).toHaveAttribute("aria-pressed", "true");
    await (await hideButton(page)).click();
    await expect(link(page)).toHaveCount(0);
    await expect.poll(() => saved(page)).toHaveLength(1);
    await expect(notice(page)).toContainText("aus den Favoriten entfernt");
    await notice(page).getByRole("button", { name: "Rückgängig" }).click();
    await expect(star.first()).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => saved(page)).toEqual([]);
  });

  test("their page sends signed-out visitors to sign in, and says when there are none", async ({ page }) => {
    await page.goto("/hidden");
    await expect(page).toHaveURL("/login?next=%2Fhidden");
    await addAuthenticator(page);
    await page.getByRole("button", { name: "Konto mit Passkey erstellen" }).click();
    await expect(page).toHaveURL("/hidden");
    await expect(page.getByText("Du hast keine Touren ausgeblendet.")).toBeVisible();
  });

  test("the list with a hidden tour has no WCAG 2.2 AA violations, and none can be hidden signed out", async ({
    page,
  }) => {
    await page.goto("/?sort=name");
    await expect(header(page).getByRole("link", { name: "Anmelden" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Ausblenden: / })).toHaveCount(0);
    await addAuthenticator(page);
    await createAccount(page, "/?sort=name");
    await (await hideButton(page)).click();
    await expect(notice(page).getByRole("button", { name: "Rückgängig" })).toBeVisible();
    await page.getByText("1 ausgeblendete Tour", { exact: true }).click();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(violations.map((v) => `${v.id} (${v.impact}): ${v.help}`)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});
