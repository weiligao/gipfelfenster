import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { daysAfter } from "./sample-day";

// The map with swisstopo's tiles mocked: the tests make no request to a third party.

const TILE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

/** Answers every tile request with one gray pixel, and collects their URLs. */
async function mockTiles(page: Page): Promise<string[]> {
  const urls: string[] = [];
  await page.route("https://wmts.geo.admin.ch/**", (route) => {
    urls.push(route.request().url());
    return route.fulfill({
      contentType: "image/png",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: TILE,
    });
  });
  return urls;
}

const view = (page: Page, name: "Liste" | "Karte") => page.getByRole("link", { name, exact: true });
const groups = (page: Page) => page.getByRole("button", { name: /Touren, Karte vergrössern/ });
const pins = (page: Page) => page.getByRole("button", { name: /, Bewertung: / });
const card = (page: Page) => page.getByRole("region", { name: "Gewählte Tour" });

test("switches between the list and the map, and loads tiles only for the map", async ({ page }) => {
  const tiles = await mockTiles(page);
  await page.goto("/?activity=mountain-bike-tour&weather=any&conditions=any");
  await expect(page.getByRole("link", { name: /^Furka Bike/ })).toBeVisible();
  expect(tiles).toEqual([]);
  await view(page, "Karte").click();
  await expect(page).toHaveURL(/view=map/);
  await expect(pins(page)).toHaveCount(1);
  await expect(page.getByRole("link", { name: /© swisstopo/ })).toBeVisible();
  await expect.poll(() => tiles.length).toBeGreaterThan(0);
  expect(tiles.every((url) => url.includes("/ch.swisstopo.pixelkarte-farbe/"))).toBe(true);
  await page.goBack();
  await expect(page.getByRole("table")).toBeVisible();
});

test("shows a tour's card by keyboard, and Escape closes it", async ({ page }) => {
  await mockTiles(page);
  await page.goto("/?activity=mountain-bike-tour&weather=any&conditions=any&view=map");
  const geometry = page.waitForResponse(/\/api\/tours\/\d+\/geometry$/);
  await pins(page).focus();
  await page.keyboard.press("Enter");
  await expect(card(page)).toBeFocused();
  await expect(card(page)).toContainText("Höchster Punkt: 2'309 m");
  await expect(card(page)).toContainText("1'300 m");
  await expect(card(page).getByRole("term")).toHaveText([
    "Ziel",
    "Schwierigkeit",
    "Aufstieg",
    "Abstieg",
    "Reisezeit",
    "Wetter",
    "Verhältnisse",
  ]);
  const { value } = (await (await geometry).json()) as { value: { line: unknown[] } };
  expect(value.line.length).toBeGreaterThan(1);
  await expect(card(page)).not.toContainText("Route fehlt");
  await expect(page.locator(".maplibregl-marker").filter({ hasText: /^Start \/ EndeAndermatt$/ })).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);
});

test("has the list's tours on the winter map: groups open, and a tour without a line says so", async ({ page }) => {
  const tiles = await mockTiles(page);
  await page.goto("/?activity=ski-tour&view=map");
  await expect(page.getByText("4 Touren auf der Karte.")).toBeAttached();
  await groups(page).first().click();
  await expect(pins(page).first()).toBeVisible();
  await page.getByRole("button", { name: /Rügge Tälti, Bewertung: Gut/ }).click();
  await expect(card(page)).toContainText("Route fehlt bei Camptocamp");
  // Its waypoints have their names, and the start and the end theirs too.
  await expect(
    page
      .locator(".maplibregl-marker")
      .filter({ hasText: /^(Start|Ende)/ })
      .first(),
  ).toBeVisible();
  expect(tiles.every((url) => url.includes("/ch.swisstopo.pixelkarte-farbe-winter/"))).toBe(true);
});

test("shows winter hikes on the winter map", async ({ page }) => {
  const tiles = await mockTiles(page);
  await page.goto("/?activity=winter-hike&weather=any&conditions=any&view=map");
  await expect(pins(page)).toHaveCount(1);
  await expect.poll(() => tiles.length).toBeGreaterThan(0);
  expect(tiles.every((url) => url.includes("/ch.swisstopo.pixelkarte-farbe-winter/"))).toBe(true);
});

test("a changed filter changes the map, and the view stays", async ({ page }) => {
  await mockTiles(page);
  await page.goto("/?activity=ski-tour&view=map");
  await expect(page.getByText("4 Touren auf der Karte.")).toBeAttached();
  await page.getByText("Wandern", { exact: true }).click();
  await expect(page).toHaveURL(/activity=hike.*view=map/);
  await expect(page.getByText("4 Touren auf der Karte.")).toHaveCount(0);
  await expect(page.getByText(/Touren auf der Karte\./)).toBeAttached();
});

test("a changed filter loads the map's tours without waiting for the page", async ({ page }) => {
  await mockTiles(page);
  await page.goto("/?activity=ski-tour&view=map");
  await expect(page.getByText("4 Touren auf der Karte.")).toBeAttached();
  const markers = page.waitForRequest(/\/api\/tours\/map\?activity=hike/);
  // The page's answer is held back until the map has asked for its tours.
  await page.route(/\/\?activity=hike/, async (route) => {
    await markers;
    await route.continue();
  });
  await page.getByText("Wandern", { exact: true }).click();
  await expect(page).toHaveURL(/activity=hike.*view=map/);
});

test("opens with the tour the URL names, also when the filters leave it out", async ({ page }) => {
  await mockTiles(page);
  const answer = await page.request.get(
    "/api/tours?activity=snowshoe-tour&grade-min=3&grade-max=3&weather=any&conditions=any",
  );
  const { tours } = (await answer.json()) as { tours: { id: number }[] };
  await page.goto(`/?activity=snowshoe-tour&grade-min=1&grade-max=1&view=map&tour=${tours[0]?.id}`);
  await expect(card(page)).toContainText("Crête du Moléson");
  await expect(page.getByRole("button", { name: /^Crête du Moléson.*Bewertung/ })).toHaveCount(1);
});

test("opens at the tour the URL names, without loading tiles on a way there", async ({ page }) => {
  const tiles = await mockTiles(page);
  const zooms = () => new Set(tiles.map((url) => /\/3857\/(\d+)\//.exec(url)?.[1]));
  await page.goto("/?activity=snowshoe-tour&weather=any&conditions=any");
  const title = page.getByRole("link", { name: /Von Les Rosalys$/ });
  const id = (await title.getAttribute("href"))?.split("/").at(-1);
  for (const path of [`/tour/${id}`, `/?activity=snowshoe-tour&view=map&tour=${id}`]) {
    tiles.length = 0;
    await page.goto(path);
    // Its variants are there too.
    await expect(page.locator(".maplibregl-marker").filter({ hasText: /^2$/ }).first()).toBeVisible();
    await expect.poll(() => tiles.length).toBeGreaterThan(0);
    await page.waitForLoadState("networkidle");
    expect([...zooms()]).toHaveLength(1);
  }
});

test("switches between a tour's variants, in the card and on the map", async ({ page }) => {
  await mockTiles(page);
  const answer = await page.request.get(
    "/api/tours?activity=snowshoe-tour&grade-min=3&grade-max=3&weather=any&conditions=any",
  );
  const { tours } = (await answer.json()) as { tours: { id: number; title: string }[] };
  const [first, second] = tours.filter(({ title }) => title.startsWith("Crête du Moléson"));
  if (!first || !second) {
    throw new Error("The sample has two routes to the Moléson");
  }
  // Without the target, which both share.
  const link = ({ title }: { title: string }) =>
    page.getByRole("link", { name: title.replace(/^.*?: /, ""), exact: true });
  const variant = (tour: { title: string }) => card(page).locator(link(tour));
  // The sample's two share one line: the second is moved aside, so that a click tells them apart.
  await page.route(`**/api/tours/${second.id}/geometry`, async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as { value: { line: number[][] } };
    body.value.line = body.value.line.map(([lon = 0, ...rest]) => [lon + 0.03, ...rest]);
    await route.fulfill({ json: body });
  });
  // Nor may the thin line of another tour be the first one found.
  await page.route("**/api/tours/lines/**", (route) => route.fulfill({ json: { lines: [] } }));
  // WT1 leaves both out: only the URL and the variants lead to them.
  await page.goto(`/?activity=snowshoe-tour&grade-min=1&grade-max=1&view=map&tour=${first.id}`);
  await expect(card(page).getByRole("heading", { name: "Weitere Varianten" })).toBeVisible();

  // Each has a number of its own color before its name and on its line, also once the other one is chosen.
  const markOf = async (place: Locator) => {
    const mark = place.locator("span[aria-hidden=true][style]").first();
    return [await mark.textContent(), await mark.getAttribute("style")];
  };
  const entry = (tour: { title: string }) =>
    card(page)
      .getByRole("listitem")
      .filter({ has: link(tour) });
  const heading = card(page).getByRole("heading", { level: 2 });
  const [firstMark, secondMark] = [await markOf(heading), await markOf(entry(second))];
  expect([firstMark[0], secondMark[0]].sort()).toEqual(["1", "2"]);
  expect(firstMark[1]).not.toBe(secondMark[1]);
  const onMap = page.locator(".maplibregl-marker > span[aria-hidden=true][style]");
  await expect(onMap).toHaveText(["1", "2"]);

  // Neither the page nor the map's other tours change: neither is asked for again.
  const asked: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname === "/" || pathname === "/api/tours/map") {
      asked.push(request.url());
    }
  });
  await variant(second).click();
  await expect(page).toHaveURL(new RegExp(`tour=${second.id}`));
  await expect(card(page).getByRole("heading", { level: 2 })).toContainText(second.title);
  await expect(variant(first)).toBeVisible();
  expect([await markOf(entry(first)), await markOf(heading)]).toEqual([firstMark, secondMark]);
  await expect(onMap).toHaveText(["1", "2"]);
  await page.goBack();
  await expect(card(page).getByRole("heading", { level: 2 })).toContainText(first.title);
  await page.goForward();
  await expect(card(page).getByRole("heading", { level: 2 })).toContainText(second.title);
  expect(asked).toEqual([]);

  // Now the first is the thin line. The pointer finds it, wherever the zoom has put it.
  const canvas = page.locator("canvas.maplibregl-canvas");
  await expect(async () => {
    const box = await canvas.boundingBox();
    if (!box) {
      throw new Error("The map has no canvas");
    }
    for (let y = 20; y < box.height; y += 20) {
      for (let x = 10; x < box.width; x += 20) {
        await page.mouse.move(box.x + x, box.y + y);
        if (await canvas.evaluate((element) => element.style.cursor === "pointer")) {
          await page.mouse.click(box.x + x, box.y + y);
          await expect(page).toHaveURL(new RegExp(`tour=${first.id}`), { timeout: 3000 });
          return;
        }
      }
    }
    throw new Error("No variant found on the map");
  }).toPass();
  await expect(card(page).getByRole("heading", { level: 2 })).toContainText(first.title);
});

/** A place on the map where a click chooses a line, found by the pointer it gives; null when no line is in view. */
const lineOnMap = (page: Page) =>
  page.locator("canvas.maplibregl-canvas").evaluate((canvas) => {
    canvas.scrollIntoView({ block: "nearest" });
    const { left, top, right, bottom } = canvas.getBoundingClientRect();
    for (let y = Math.max(top, 0) + 10; y < Math.min(bottom, window.innerHeight); y += 15) {
      for (let x = left + 10; x < right; x += 15) {
        if (document.elementFromPoint(x, y) === canvas) {
          canvas.dispatchEvent(new MouseEvent("mousemove", { clientX: x, clientY: y, bubbles: true }));
          if ((canvas as HTMLElement).style.cursor === "pointer") {
            return { x, y };
          }
        }
      }
    }
    return null;
  });

test("zoomed in, has the lines of the tours the filters leave, to choose them by", async ({ page }) => {
  await mockTiles(page);
  const tiles: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/api/tours/lines/")) {
      tiles.push(pathname);
    }
  });
  const query = "?activity=mountain-bike-tour&weather=any&conditions=any";
  await page.goto(`/${query}&view=map`);
  await expect(pins(page)).toHaveCount(1);
  await page.waitForLoadState("networkidle");
  // All of Switzerland: too far out.
  expect(tiles).toEqual([]);

  // Opened at the tour, and zoomed in there.
  const answer = await page.request.get(`/api/tours${query}`);
  const { tours } = (await answer.json()) as { tours: { id: number }[] };
  await page.goto(`/${query}&view=map&tour=${tours[0]?.id}`);
  await expect(card(page)).toContainText("Furka Bike");
  await expect(async () => {
    const pin = await pins(page).boundingBox();
    if (!pin) {
      throw new Error("The tour has no marker in view");
    }
    await page.mouse.dblclick(pin.x - 10, pin.y + pin.height / 2);
    await expect.poll(() => tiles.length, { timeout: 1500 }).toBeGreaterThan(0);
  }).toPass();
  expect(tiles.every((path) => /^\/api\/tours\/lines\/mountain-bike-tour\/\d{3}\/\d{3}$/.test(path))).toBe(true);
  // Its line is one of the thin ones once its card is closed.
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);
  await expect.poll(() => lineOnMap(page)).not.toBeNull();

  // It goes with the tour, and comes back with it.
  const search = page.getByRole("textbox", { name: "Tour oder Ziel suchen" });
  await search.fill("Niremont");
  await expect(pins(page)).toHaveCount(0);
  await expect.poll(() => lineOnMap(page)).toBeNull();
  await search.fill("");
  await expect(pins(page)).toHaveCount(1);

  await expect(async () => {
    const place = await lineOnMap(page);
    if (!place) {
      throw new Error("No line found on the map");
    }
    await page.mouse.click(place.x, place.y);
    await expect(card(page)).toContainText("Furka Bike", { timeout: 3000 });
  }).toPass();
});

test("the URL's tour goes when its card is closed or another tour is chosen", async ({ page }) => {
  await mockTiles(page);
  const answer = await page.request.get(
    "/api/tours?activity=snowshoe-tour&grade-min=3&grade-max=3&weather=any&conditions=any",
  );
  const { tours } = (await answer.json()) as { tours: { id: number }[] };
  const linked = `/?activity=snowshoe-tour&grade-min=1&grade-max=1&weather=any&conditions=any&view=map&tour=${tours[0]?.id}`;
  const pin = (title: string) => page.getByRole("button", { name: new RegExp(`^${title}.*Bewertung`) });

  await page.goto(linked);
  await expect(card(page)).toContainText("Crête du Moléson");
  await page.keyboard.press("Escape");
  await expect(page).not.toHaveURL(/tour=/);
  await expect(card(page)).toHaveCount(0);
  // The filters leave it out.
  await expect(pin("Crête du Moléson")).toHaveCount(0);

  // Without its route, the map stays on all of Switzerland, where the two are a group.
  await page.route("**/geometry", (route) => route.fulfill({ status: 500, body: "{}" }));
  await page.goto(linked);
  await expect(card(page)).toContainText("Crête du Moléson");
  // Again when the map, still settling after its load, stops the zoom. The group can go away between the
  // check and the key press, so the press has a limit; a zoom takes over 2 s on a slow machine.
  await expect(async () => {
    if (await groups(page).isVisible()) {
      await groups(page).press("Enter", { timeout: 1000 });
    }
    await expect(pin("Niremont")).toBeVisible({ timeout: 4000 });
  }).toPass();
  await pin("Niremont").press("Enter");
  await expect(page).not.toHaveURL(/tour=/);
  await expect(card(page)).toContainText("Niremont");
});

test("shows a layer with its legend only once it is switched on, on the map and on a tour's page", async ({ page }) => {
  const tiles = await mockTiles(page);
  const slopes = () => tiles.filter((url) => url.includes("/ch.swisstopo.hangneigung-ueber_30/"));
  const zones = () => tiles.filter((url) => url.includes("/ch.bafu.wrz-wildruhezonen_portal/"));
  const reserves = () => tiles.filter((url) => url.includes("/ch.bafu.wrz-jagdbanngebiete_select/"));
  const trails = () => tiles.filter((url) => url.includes("/ch.swisstopo.swisstlm3d-wanderwege/"));
  await page.goto("/?activity=mountain-bike-tour&weather=any&conditions=any");
  const tour = await page.getByRole("link", { name: /^Furka Bike/ }).getAttribute("href");
  for (const path of ["/?activity=mountain-bike-tour&weather=any&conditions=any&view=map", tour ?? ""]) {
    tiles.length = 0;
    await page.goto(path);
    await expect.poll(() => tiles.length).toBeGreaterThan(0);
    await page.waitForLoadState("networkidle");
    expect([...slopes(), ...trails(), ...zones(), ...reserves()]).toEqual([]);

    const button = page.getByRole("button", { name: "Kartenebenen" });
    await button.evaluate((element) => {
      window.scrollBy(0, element.getBoundingClientRect().bottom - window.innerHeight + 150);
    });
    await button.press("Enter");
    const layers = page.getByRole("dialog", { name: "Kartenebenen" });
    await expect(layers.getByText("30–35°")).toHaveCount(0);
    await layers.getByRole("checkbox", { name: "Hänge über 30°" }).press("Space");
    await expect(layers.getByText("30–35°")).toBeVisible();
    await expect.poll(() => slopes().length).toBeGreaterThan(0);
    expect(trails()).toEqual([]);
    await layers.getByRole("checkbox", { name: "Wanderwege" }).check();
    await expect(layers.getByText("Bergwanderweg")).toBeVisible();
    await expect.poll(() => trails().length).toBeGreaterThan(0);
    // The legends don't grow out of the window, wherever the button is.
    await expect(layers.getByText("ohne Sperrungen")).toBeInViewport({ ratio: 1 });
    expect([...zones(), ...reserves()]).toEqual([]);
    // One switch for both of its layers.
    await layers.getByRole("checkbox", { name: "Wildruhezonen" }).check();
    await expect(layers.getByText("Empfohlene Zone")).toBeVisible();
    await expect.poll(() => zones().length).toBeGreaterThan(0);
    await expect.poll(() => reserves().length).toBeGreaterThan(0);
    await expect(layers.getByText("Nicht alle Kantone liefern Daten")).toBeVisible();
    // With every legend open the note can be taller than the window: it scrolls.
    const link = layers.getByRole("link", { name: /wildruhezonen\.ch/ });
    await link.scrollIntoViewIfNeeded();
    await expect(link).toBeInViewport({ ratio: 1 });
    await layers.getByRole("checkbox", { name: "Hänge über 30°" }).uncheck();
    await expect(layers.getByText("30–35°")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(layers).toBeHidden();
  }
});

test("offers the routes that fit the tour type, and another type switches them off", async ({ page }) => {
  const tiles = await mockTiles(page);
  const from = (layer: string) => tiles.filter((url) => url.includes(`/${layer}/`)).length;
  await page.goto("/?activity=ski-tour&weather=any&conditions=any&view=map");
  const layers = page.getByRole("dialog", { name: "Kartenebenen" });
  const open = async (...names: string[]) => {
    await page.getByRole("button", { name: "Kartenebenen" }).press("Enter");
    await expect(layers.getByRole("listitem").filter({ has: page.getByRole("checkbox") })).toHaveText(
      names.map((name) => new RegExp(`^${name}`)),
    );
  };
  const box = (name: string) => layers.getByRole("checkbox", { name });
  const choose = async (type: string, url: RegExp) => {
    await page.keyboard.press("Escape");
    // The data check among the advanced filters, further down, has a source of the same name.
    await page.getByText(type, { exact: true }).first().click();
    await expect(page).toHaveURL(url);
  };

  await open("Hänge über 30°", "Skirouten", "Wildruhezonen");
  await box("Skirouten").check();
  await box("Hänge über 30°").check();
  await expect(layers.getByText("weder Namen noch Schwierigkeit")).toBeVisible();
  await expect.poll(() => from("ch.swisstopo-karto.skitouren")).toBeGreaterThan(0);

  await choose("Schneeschuhtour", /activity=snowshoe-tour/);
  await open("Hänge über 30°", "Schneeschuhrouten", "Wildruhezonen");
  await expect(box("Hänge über 30°")).toBeChecked();
  await expect(box("Schneeschuhrouten")).not.toBeChecked();
  await box("Schneeschuhrouten").check();
  await expect(layers.getByText("weder Namen noch Schwierigkeit")).toBeVisible();
  await expect.poll(() => from("ch.swisstopo-karto.schneeschuhrouten")).toBeGreaterThan(0);
  await expect.poll(() => from("ch.astra.schneeschuhwanderwege")).toBeGreaterThan(0);

  await choose("Winterwandern", /activity=winter-hike/);
  await open("Hänge über 30°", "Winterwanderwege", "Wildruhezonen");
  await expect(box("Winterwanderwege")).not.toBeChecked();
  await box("Winterwanderwege").check();
  await expect.poll(() => from("ch.astra.winterwanderwege")).toBeGreaterThan(0);

  await choose("Wandern", /activity=hike/);
  await open("Hänge über 30°", "Wanderwege", "Wildruhezonen");

  // The ski routes are off the map too, not only out of the list: moving it loads none of their tiles.
  const before = from("ch.swisstopo-karto.skitouren");
  const slopes = from("ch.swisstopo.hangneigung-ueber_30");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Vergrössern", exact: true }).press("Enter");
  await expect.poll(() => from("ch.swisstopo.hangneigung-ueber_30")).toBeGreaterThan(slopes);
  expect(from("ch.swisstopo-karto.skitouren")).toBe(before);

  await choose("Skitour", /activity=ski-tour/);
  await open("Hänge über 30°", "Skirouten", "Wildruhezonen");
  await expect(box("Skirouten")).not.toBeChecked();
});

test("lays the day's weather over the map, morning or afternoon, on days with a forecast", async ({ page, today }) => {
  await mockTiles(page);
  const asked: string[] = [];
  page.on("response", (response) => {
    const [, path] = /\/api\/weather-maps\/\d+\/(.*)$/.exec(response.url()) ?? [];
    if (path) {
      asked.push(`${response.status()} ${path}`);
    }
  });
  const day = daysAfter(today, 2);
  const layers = page.getByRole("dialog", { name: "Kartenebenen" });
  const open = () => page.getByRole("button", { name: "Kartenebenen" }).press("Enter");
  const answer = await page.request.get("/api/tours?activity=ski-tour&weather=any&conditions=any");
  const { tours } = (await answer.json()) as { tours: { id: number }[] };
  for (const path of [
    `/?activity=ski-tour&date=${day}&weather=any&conditions=any&view=map`,
    `/tour/${tours[0]?.id}?date=${day}`,
  ]) {
    asked.length = 0;
    await page.goto(path);
    await open();
    const weather = layers.getByRole("combobox", { name: "Prognose" });
    // Without thunderstorms, which ski tours aren't rated by.
    await expect(weather.getByRole("option")).toHaveText([
      "Keine",
      "Niederschlag",
      "Bewölkung",
      "Böen",
      "Nebel",
      "Neuschnee",
      "Schneehöhe",
    ]);
    await expect(layers.getByRole("radio")).toHaveCount(0);
    expect(asked).toEqual([]);
    await weather.selectOption("Niederschlag");
    await expect(layers.getByText("ab 5 mm/h")).toBeVisible();
    await expect(layers.getByText(/^Prognose MeteoSwiss vom/)).toBeVisible();
    await expect(layers.getByRole("radio", { name: "Vormittag, 8–12 Uhr" })).toBeChecked();
    await expect.poll(() => asked).toEqual([`200 ${day}/morning/precipitation`]);
    await layers.getByRole("radio", { name: "Nachmittag, 12–16 Uhr" }).check();
    await expect.poll(() => asked.at(-1)).toBe(`200 ${day}/afternoon/precipitation`);
    await weather.selectOption("Böen");
    await expect.poll(() => asked.at(-1)).toBe(`200 ${day}/afternoon/gusts`);
    // The snow is one picture a day.
    await weather.selectOption("Neuschnee");
    await expect(layers.getByRole("radio")).toHaveCount(0);
    await expect.poll(() => asked.at(-1)).toBe(`200 ${day}/day/freshSnow`);
    await expect(layers.getByRole("alert")).toHaveCount(0);
    await weather.selectOption("Keine");
    await expect(layers.getByText(/^Prognose MeteoSwiss vom/)).toHaveCount(0);
  }
  // The forecast ends before: no layer, and no empty map that looks like clear weather.
  await page.goto(`/?activity=ski-tour&date=${daysAfter(today, 7)}&weather=any&conditions=any&view=map`);
  await open();
  await expect(layers.getByRole("checkbox", { name: "Wildruhezonen" })).toBeVisible();
  await expect(layers.getByRole("combobox")).toHaveCount(0);
});

test("lays the avalanche danger of SLF's bulletin over the map, on its days and for the types it rates", async ({
  page,
  today,
}) => {
  await mockTiles(page);
  const asked: string[] = [];
  page.on("response", (response) => {
    const [, day] = /\/api\/avalanche-maps\/\d+\/(.*)$/.exec(response.url()) ?? [];
    if (day) {
      asked.push(`${response.status()} ${day}`);
    }
  });
  const layers = page.getByRole("dialog", { name: "Kartenebenen" });
  const choice = layers.getByRole("combobox", { name: "Prognose" });
  const danger = layers.getByRole("option", { name: "Lawinengefahr" });
  const open = () => page.getByRole("button", { name: "Kartenebenen" }).press("Enter");
  const tomorrow = daysAfter(today, 1);
  const answer = await page.request.get("/api/tours?activity=ski-tour&weather=any&conditions=any");
  const { tours } = (await answer.json()) as { tours: { id: number }[] };
  for (const path of [
    `/?activity=ski-tour&date=${tomorrow}&weather=any&conditions=any&view=map`,
    `/tour/${tours[0]?.id}?date=${tomorrow}`,
  ]) {
    asked.length = 0;
    await page.goto(path);
    await open();
    await expect(danger).toBeAttached();
    expect(asked).toEqual([]);
    await choice.selectOption("Lawinengefahr");
    await expect.poll(() => asked).toEqual([`200 ${tomorrow}`]);
    await expect(layers.getByText("3 Erheblich")).toBeVisible();
    await expect(layers.getByText("Nicht bewertet")).toBeVisible();
    await expect(layers.getByRole("link", { name: /^Lawinenbulletin SLF vom/ })).toBeVisible();
    await expect(layers.getByRole("radio")).toHaveCount(0);
    await expect(layers.getByRole("alert")).toHaveCount(0);
  }
  // The bulletin ends tomorrow, and mountain bike tours aren't rated by it.
  for (const path of [
    `/?activity=ski-tour&date=${daysAfter(today, 2)}&weather=any&conditions=any&view=map`,
    `/?activity=mountain-bike-tour&date=${tomorrow}&weather=any&conditions=any&view=map`,
  ]) {
    await page.goto(path);
    await open();
    await expect(choice).toBeVisible();
    await expect(danger).toHaveCount(0);
  }
});

test("another tour type switches off a weather layer it doesn't have", async ({ page }) => {
  await mockTiles(page);
  await page.goto("/?activity=ski-tour&weather=any&conditions=any&view=map");
  const layers = page.getByRole("dialog", { name: "Kartenebenen" });
  const weather = layers.getByRole("combobox", { name: "Prognose" });
  const open = () => page.getByRole("button", { name: "Kartenebenen" }).press("Enter");
  await open();
  await weather.selectOption("Neuschnee");
  await page.keyboard.press("Escape");
  await page.getByText("Wandern", { exact: true }).first().click();
  await expect(page).toHaveURL(/activity=hike/);
  await open();
  await expect(weather.getByRole("option", { name: "Gewitter" })).toBeAttached();
  await expect(weather).toHaveValue("");
});

test("says so when the weather or the danger can't be loaded", async ({ page }) => {
  await mockTiles(page);
  await page.route(/\/api\/(weather|avalanche)-maps\//, (route) => route.fulfill({ status: 404, body: "{}" }));
  await page.goto("/?activity=ski-tour&weather=any&conditions=any&view=map");
  await page.getByRole("button", { name: "Kartenebenen" }).press("Enter");
  const layers = page.getByRole("dialog", { name: "Kartenebenen" });
  const choice = layers.getByRole("combobox", { name: "Prognose" });
  for (const layer of ["Niederschlag", "Lawinengefahr"]) {
    await choice.selectOption(layer);
    await expect(layers.getByRole("alert")).toContainText("konnte nicht geladen werden");
    await choice.selectOption("Keine");
    await expect(layers.getByRole("alert")).toHaveCount(0);
  }
});

test("says so when the tours can't be loaded", async ({ page }) => {
  await mockTiles(page);
  await page.route("**/api/tours/map?**", (route) => route.fulfill({ status: 500, body: "{}" }));
  await page.goto("/?activity=ski-tour&view=map");
  await expect(page.getByText(/Touren nicht geladen/)).toBeVisible();
});

test("the map and its card have no WCAG 2.2 AA violations and no horizontal scroll", async ({ page }) => {
  await mockTiles(page);
  await page.goto("/?activity=mountain-bike-tour&weather=any&conditions=any&view=map");
  await pins(page).click();
  await expect(card(page).getByText("1'300 m").first()).toBeVisible();
  await page.getByRole("button", { name: "Kartenebenen" }).click();
  await page.getByRole("checkbox", { name: "Hänge über 30°" }).check();
  await page.getByRole("checkbox", { name: "Wanderwege" }).check();
  await page.getByRole("combobox", { name: "Prognose" }).selectOption("Schneehöhe");
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("marks a closure on the chosen tour's card", async ({ page }) => {
  await mockTiles(page);
  await page.goto("/?activity=hike&weather=any&conditions=any&q=pazolastock&view=map");
  await pins(page).first().click();
  await card(page).getByRole("button", { name: "Sperrungen" }).click();
  await expect(page.getByRole("dialog", { name: "Sperrungen" })).toContainText("Mit Umleitung");
});
