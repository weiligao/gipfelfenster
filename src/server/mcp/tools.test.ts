import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ACTIVITIES, ACTIVITY_SLUG, parseTourQuery, swissDate } from "@/lib/tour-search";
import * as schema from "@/server/db/schema";
import { searchDay } from "@/server/search";
import { seedSample } from "@/server/tours/sample";
import { getReferenceData, getTourDetails, searchTours, searchToursInput } from "./tools";

// The sample tours in a real database, so the answers come through the same search as the pages'.
const database = vi.hoisted((): { db: unknown } => ({ db: null }));
vi.mock("@/server/db/client", () => ({ appDb: () => database.db }));
vi.mock("next/cache", () => ({ unstable_cache: (load: unknown) => load }));

let client: PGlite;

beforeAll(async () => {
  // Only the date: the database needs real timers.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-14T09:00:00Z") });
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  await seedSample(db, new Date("2026-12-14T03:00:00Z"), "2026-12-14", { hikeCopies: 19, stages: true });
  // The sample has no obstacle-free hike and no stop on the way: a made-up route and a hut get one.
  await client.exec(`
    UPDATE legs SET grade_original = 'handicap-medium' WHERE title LIKE '%Rheinquelle%';
    UPDATE nodes SET stop_id = '8501007', stop_distance_m = 100 WHERE name = 'Badushütte';
  `);
  database.db = db;
}, 60_000);

afterAll(async () => {
  vi.useRealTimers();
  await client.close();
});

type Result = Awaited<ReturnType<typeof searchTours>>;

function parse(result: Result) {
  expect(result.isError).toBeFalsy();
  return JSON.parse(result.content[0]?.text ?? "");
}

function errorOf(result: Result) {
  expect(result.isError).toBe(true);
  return result.content[0]?.text;
}

const EVERY = {
  min_weather: "any",
  min_conditions: "any",
  include_without_connection: true,
  include_closed: true,
} satisfies Partial<Parameters<typeof searchTours>[0]>;

const titles = (answer: { tours: { title: string }[] }) => answer.tours.map(({ title }) => title);
const idOf = async (activity: string, title: string): Promise<number> =>
  parse(await searchTours({ ...EVERY, activity, text: title })).tours[0].id;

describe("searchTours", () => {
  it("finds the tours the home page has for tomorrow, and says which defaults hid others", async () => {
    const answer = parse(await searchTours({ activity: "ski-tour" }));
    const page = await searchDay(parseTourQuery("?activity=ski-tour"), swissDate(new Date()));
    expect(answer).toMatchObject({
      date: "2026-12-15",
      station: "Zürich HB",
      has_travel_times: true,
      has_forecast: true,
      applied_defaults: { min_weather: "good", min_conditions: "good", include_without_connection: false },
      total: page.results.total,
    });
    expect(titles(answer)).toEqual(titles(page.results));
    expect(answer.total).toBeGreaterThan(0);
  });

  it("credits every source with its license and tells calculated values apart", async () => {
    const answer = parse(await searchTours({ ...EVERY, activity: "ski-tour" }));
    const sources = Object.fromEntries(answer.sources.map((source: { name: string }) => [source.name, source]));
    expect(sources).toMatchObject({
      Camptocamp: { license: { name: "CC BY-SA 3.0" }, parsed: ["grade"], calculated: ["target"] },
      "opentransportdata.swiss": { calculated: ["travel"], as_of: "2026-12-14T03:00:00.000Z" },
      SLF: { license: { name: "CC BY 4.0" }, calculated: ["conditions"] },
      "MeteoSwiss (ICON-CH1/CH2)": { license: { name: "CC BY 4.0" }, calculated: ["weather", "conditions"] },
    });
    for (const tour of answer.tours) {
      expect(tour.source_url).toMatch(/^https:\/\/www\.camptocamp\.org\/routes\//);
      expect(tour.page_url).toBe(`https://gipfelfenster.vercel.app/tour/${tour.id}?date=2026-12-15`);
    }
    expect(answer.note).toContain("never mean that a tour is safe");
  });

  it("links the site's list with the same tours", async () => {
    const args = {
      activity: "ski-tour",
      grade_min: "WS",
      ascent_min_m: 1000,
      ascent_max_m: 1300,
      descent_max_m: 2000,
      travel_max_hours: 5,
      sort: "ascent",
      order: "desc",
      include_without_connection: true,
      min_conditions: "fair",
      date: "2026-12-16",
      min_weather: "any",
    } as const;
    const answer = parse(await searchTours(args));
    const linked = await searchDay(parseTourQuery(new URL(answer.search_url).search), swissDate(new Date()));
    expect(titles(answer)).toEqual(titles(linked.results));
    expect(answer.tours.map((tour: { ascent_m: number }) => tour.ascent_m)).toEqual([1250, 1100]);
  });

  it("gives the reasons of a rating, with the place and the half of the day", async () => {
    const answer = parse(await searchTours({ ...EVERY, activity: "ski-tour", date: "2026-12-16", text: "badus" }));
    expect(answer.tours).toHaveLength(1);
    expect(answer.tours[0].weather).toMatchObject({ rating: "poor" });
    expect(answer.tours[0].weather.reasons[0]).toMatch(/^Gusts 78 km\/h \(.+, afternoon\)$/);
  });

  it("pages through the tours", async () => {
    const search = { ...EVERY, activity: "hike" };
    const [first, second] = [parse(await searchTours(search)), parse(await searchTours({ ...search, page: 2 }))];
    expect(first).toMatchObject({ page: 1, pages: 2 });
    expect(first.tours).toHaveLength(20);
    expect(second.tours).toHaveLength(first.total - 20);
    expect(titles(first)).not.toContain(titles(second)[0]);
  });

  it("says that a day has no forecast and no travel times", async () => {
    const answer = parse(await searchTours({ activity: "ski-tour", date: "2027-02-01" }));
    expect(answer).toMatchObject({ has_forecast: false, has_travel_times: false, travel_times_until: "2026-12-18" });
    expect(answer.tours[0]).toMatchObject({ weather: null, conditions: null, travel: null });
    expect(answer.sources.map(({ name }: { name: string }) => name)).toEqual(["Camptocamp"]);
  });

  it("finds only obstacle-free hikes up to a grade for wheelchairs", async () => {
    const search = { ...EVERY, activity: "hike" };
    const answer = parse(await searchTours({ ...search, barrier_free_up_to: "medium" }));
    expect(answer.total).toBe(2);
    expect(answer.tours).toMatchObject(Array(2).fill({ wheelchair_grade: "medium" }));
    expect(answer.search_url).toContain("barrier-free=only&barrier-free-max=2");
    expect(parse(await searchTours({ ...search, barrier_free_up_to: "difficult" })).total).toBe(2);
    expect(parse(await searchTours({ ...search, barrier_free_up_to: "easy" })).total).toBe(0);
  });

  it("limits the length, and refuses where tours have none", async () => {
    const hikes = { ...EVERY, activity: "hike" };
    const answer = parse(await searchTours({ ...hikes, distance_max_km: 10 }));
    expect(answer.total).toBeGreaterThan(0);
    expect(answer.total).toBeLessThan(parse(await searchTours(hikes)).total);
    expect(answer.tours[0].distance_km).toBeLessThanOrEqual(10);
    expect(answer.search_url).toContain("distance-max=10");
    expect((await searchTours({ ...EVERY, activity: "ski-tour", distance_max_km: 10 })).isError).toBe(true);
    expect((await searchTours({ ...hikes, distance_max_km: 40 })).isError).toBe(true);
    expect((await searchTours({ ...EVERY, activity: "cycling-tour", distance_max_km: 40 })).isError).toBeUndefined();
  });

  it("limits the style of cross-country trails, and refuses it for the others", async () => {
    const answer = parse(await searchTours({ ...EVERY, activity: "cross-country-ski", style: "skating" }));
    expect(answer.tours[0].styles).toEqual(["classic", "skating"]);
    expect(answer.search_url).toContain("style=skating");
    expect((await searchTours({ ...EVERY, activity: "hike", style: "skating" })).isError).toBe(true);
  });

  it("takes a level whatever its case, as it once was in lower case", async () => {
    const search = { ...EVERY, activity: "cross-country-ski" };
    const easy = parse(await searchTours({ ...search, grade_max: "Leicht" }));
    expect(easy.total).toBeGreaterThan(0);
    expect(parse(await searchTours({ ...search, grade_max: "leicht" })).total).toBe(easy.total);
  });

  it("finds only tours with a recent report, like the site", async () => {
    const every = parse(await searchTours({ ...EVERY, activity: "ski-tour" }));
    const answer = parse(await searchTours({ ...EVERY, activity: "ski-tour", with_recent_report: true }));
    const linked = await searchDay(parseTourQuery(new URL(answer.search_url).search), swissDate(new Date()));
    expect(titles(answer)).toEqual(titles(linked.results));
    expect(answer.total).toBeGreaterThan(0);
    expect(answer.total).toBeLessThan(every.total);
  });

  it("leaves out tours that a closure blocks unless asked, and says so where closures are looked for", async () => {
    const search = { ...EVERY, activity: "cycling-tour", include_closed: undefined };
    const answer = parse(await searchTours(search));
    expect(answer).toMatchObject({ total: 0, applied_defaults: { include_closed: false } });
    const every = parse(await searchTours({ ...search, include_closed: true }));
    expect(every.total).toBe(1);
    expect(every.search_url).toContain("closed=any");
    expect(parse(await searchTours({ ...EVERY, activity: "ski-tour" })).applied_defaults).toEqual({});
  });

  it("says what the source gives for a converted grade, and nothing for one it has itself", async () => {
    const [bike] = parse(await searchTours({ ...EVERY, activity: "mountain-bike-tour", text: "furka" })).tours;
    expect(bike).toMatchObject({ grade: "S2", grade_converted_from: "difficult" });
    const [ski] = parse(await searchTours({ ...EVERY, activity: "ski-tour", text: "badus" })).tours;
    expect(ski).not.toHaveProperty("grade_converted_from");
    const [ferrata] = parse(await searchTours({ ...EVERY, activity: "via-ferrata-tour", text: "diavolo" })).tours;
    expect(ferrata.grade).toMatch(/^K/);
  });

  it("says whether a bulletin covers the day, only for tours it is rated for", async () => {
    const bulletinOn = async (activity: string, date: string) =>
      parse(await searchTours({ activity, date })).has_avalanche_bulletin;
    expect(await bulletinOn("ski-tour", "2026-12-15")).toBe(true);
    expect(await bulletinOn("ski-tour", "2026-12-17")).toBe(false);
    expect(await bulletinOn("hike", "2026-12-15")).toBeUndefined();
  });

  it("names the ends without a stop, and the highest point where there is no target", async () => {
    const [tour] = parse(await searchTours({ ...EVERY, activity: "snowshoe-tour", text: "diablerets" })).tours;
    expect(tour).toMatchObject({ target: null, highest_point_m: 1750, ends_without_stop: ["Les Diablerets"] });
  });

  it("takes a station by name or number, and names the ones it could also be", async () => {
    const byName = parse(await searchTours({ ...EVERY, activity: "ski-tour", station: "les" }));
    expect(byName).toMatchObject({ station: "Les Paccots" });
    expect(byName.search_url).toContain("from=8501007");
    expect(byName.tours[0].page_url).toContain("from=8501007");
    expect(parse(await searchTours({ activity: "ski-tour", station: "8501003" })).station).toBe("Andermatt");
    expect(parse(await searchTours({ activity: "ski-tour", station: "8503000" })).station).toBe("Zürich HB");
  });

  it("refuses what the site would ignore, and says what is valid", async () => {
    const refused = async (args: Partial<Parameters<typeof searchTours>[0]>) =>
      errorOf(await searchTours({ activity: "ski-tour", ...args }));
    expect(await refused({ station: "Atlantis" })).toContain('No Swiss public transport stop matches "Atlantis"');
    expect(await refused({ station: "8599999" })).toContain("8599999");
    expect(await refused({ grade_max: "T3" })).toContain("Valid are: L, WS, ZS, S, SS, AS, EX");
    expect(await refused({ grade_min: "ZS", grade_max: "L" })).toContain("must not be above");
    expect(await refused({ activity: "winter-hike", grade_min: "T1" })).toContain("have no grades");
    expect(await refused({ barrier_free_up_to: "easy" })).toContain("only for the activity hike");
    expect(await refused({ activity: "hike", barrier_free_up_to: "easy", grade_max: "T1" })).toContain("are all T1");
    expect(await refused({ ascent_min_m: 1000, ascent_max_m: 500 })).toContain("must not be above");
  });

  it("only takes the steps of the site's sliders", () => {
    const valid = (args: object) => searchToursInput.safeParse({ activity: "hike", ...args }).success;
    expect(valid({ ascent_max_m: 1200, travel_max_hours: 4.5 })).toBe(true);
    expect(valid({ ascent_max_m: 1250 })).toBe(false);
    expect(valid({ travel_max_hours: 4.2 })).toBe(false);
    expect(valid({ activity: "paragliding" })).toBe(false);
    expect(valid({ date: "2026-02-30" })).toBe(false);
  });
});

describe("getTourDetails", () => {
  it("names the closures on a tour with their source", async () => {
    const answer = parse(await getTourDetails({ id: await idOf("hike", "pazolastock") }));
    expect(answer.tour.closures).toMatchObject([
      { reason: "Rockfall", dates: "until further notice", has_detour: true },
    ]);
    expect(answer.sources).toContainEqual(expect.objectContaining({ stated: ["closures"] }));
    const ski = parse(await getTourDetails({ id: await idOf("ski-tour", "badus") }));
    expect(ski.tour).not.toHaveProperty("closures");
  });

  it("names the firing in the danger zones on a tour, and nothing for a tour through none", async () => {
    const answer = parse(await getTourDetails({ id: await idOf("mountain-bike-tour", "furka"), date: "2026-12-15" }));
    expect(answer.tour.firing).toMatchObject({
      ranges: [{ name: "Furka" }],
      notices_published: true,
      on_this_day: [{ zone: "Zielgebiet Nord", times: [{ from: "08:00", to: "12:00" }, { from: "13:00" }] }],
    });
    expect(answer.sources).toContainEqual(expect.objectContaining({ name: "Schweizer Armee", stated: ["firing"] }));
    const hike = parse(await getTourDetails({ id: await idOf("hike", "pazolastock") }));
    expect(hike.tour).not.toHaveProperty("firing");
  });

  it("has the walk between a stop and the tour where it isn't right there", async () => {
    const answer = parse(await getTourDetails({ id: await idOf("snowshoe-tour", "Von Les Rosalys") }));
    const { there, back } = answer.tour.journeys;
    expect(there.walk_from_stop).toMatchObject({ ascent_m: 30, descent_m: 120 });
    expect(back.walk_to_stop).toEqual({ ...there.walk_from_stop, ascent_m: 120, descent_m: 30 });
    expect(answer.sources).toContainEqual(
      expect.objectContaining({
        name: "swisstopo (swissTLM3D)",
        calculated: ["journeys.there.walk_from_stop", "journeys.back.walk_to_stop"],
      }),
    );
  });

  it("has the journeys and each waypoint's values, linked to their sources", async () => {
    const id = await idOf("ski-tour", "badus");
    const answer = parse(await getTourDetails({ id }));
    expect(answer).toMatchObject({
      date: "2026-12-15",
      hours: { morning: "08:00-12:00", afternoon: "12:00-16:00" },
      tour: {
        id,
        activity: "ski-tour",
        journeys: {
          there: { from: "Zürich HB", to: "Oberalppass", minutes: 150 },
          back: { from: "Andermatt", to: "Zürich HB", minutes: 120 },
        },
      },
    });
    expect(answer.tour.journeys.there.timetable_url).toMatch(/^https:\/\/www\.sbb\.ch\/en\?/);
    expect(answer.tour).toMatchObject({ sunrise_at_start: "08:03", sunset_at_end: "16:38" });
    expect(answer.sources).toContainEqual(
      expect.objectContaining({ name: "NOAA", calculated: ["sunrise_at_start", "sunset_at_end"] }),
    );
    const summit = answer.tour.waypoints.find(({ name }: { name: string }) => name.startsWith("Six Madun"));
    expect(summit).toMatchObject({
      kind: "Summit",
      snow_depth_cm: 80,
      fresh_snow_24h_cm: 5,
      afternoon: { gusts_km_h: 30, wind_chill_c: -8 },
      avalanche_danger: { level: 2 },
      forecast_url: "https://www.meteoswiss.admin.ch/local-forecasts/six-madun.html",
    });
    // Neither rated on ski tours nor in the page's table.
    expect(summit).not.toHaveProperty("wet_ground_mm");
    expect(summit).not.toHaveProperty("ice_days_in_a_row");
  });

  it("links a hut's website and credits where the address comes from", async () => {
    const answer = parse(await getTourDetails({ id: await idOf("hike", "pazolastock") }));
    const hut = answer.tour.waypoints.find(({ name }: { name: string }) => name === "Badushütte");
    expect(hut).toMatchObject({ kind: "Hut or inn", website_url: "https://www.badushuette.ch/" });
    expect(answer.sources).toContainEqual(
      expect.objectContaining({ name: "OpenStreetMap", stated: ["waypoints.website_url"] }),
    );
  });

  it("links the local website of a cross-country trail", async () => {
    const answer = parse(await getTourDetails({ id: await idOf("cross-country-ski", "andermatt") }));
    expect(answer.tour).toMatchObject({
      grade: "Leicht",
      conditions: null,
      local_website_url: expect.stringMatching(/^https/),
    });
    expect(answer.sources).toContainEqual(
      expect.objectContaining({ stated: expect.arrayContaining(["local_website_url"]) }),
    );
  });

  it("links Camptocamp's reports under their own license and passes nothing on of them", async () => {
    const answer = parse(await getTourDetails({ id: await idOf("ski-tour", "blatti") }));
    expect(answer.tour.report_urls).toHaveLength(3);
    expect(answer.tour.more_reports_url).toMatch(/camptocamp\.org\/routes\/1190193/);
    expect(answer.sources).toContainEqual(
      expect.objectContaining({
        license: expect.objectContaining({ name: "CC BY-NC-ND 3.0" }),
        stated: ["report_urls"],
      }),
    );
    expect(JSON.stringify(answer.tour)).not.toMatch(/2019-03-02|excellent/);
  });

  it("compares the variants, each credited", async () => {
    const answer = parse(await getTourDetails({ id: await idOf("snowshoe-tour", "moléson rosalys") }));
    expect(answer.tour).toMatchObject({
      variants_total: 1,
      variants: [{ source: "swisstopo / SAC", grade: "WT3-", ascent_m: 810, weather: "good", conditions: "good" }],
    });
    expect(answer.sources[0]).toHaveProperty("license");
  });

  it("has a tour without a day's data, and says so", async () => {
    const answer = parse(await getTourDetails({ id: await idOf("ski-tour", "badus"), date: "2027-02-01" }));
    expect(answer.tour).toMatchObject({ journeys: { there: null, back: null } });
    expect(answer.tour.waypoints.length).toBeGreaterThan(1);
    expect(answer.tour.waypoints[0]).toMatchObject({ morning: null, afternoon: null, avalanche_danger: null });
  });

  it("has no avalanche danger on a day without a bulletin, instead of leaving it out", async () => {
    const answer = parse(await getTourDetails({ id: await idOf("ski-tour", "badus"), date: "2026-12-17" }));
    expect(answer.tour.waypoints[0]).toMatchObject({ avalanche_danger: null, morning: { sky: expect.any(String) } });
    const hike = parse(await getTourDetails({ id: await idOf("hike", "pazolastock") }));
    expect(hike.tour.waypoints[0]).not.toHaveProperty("avalanche_danger");
  });

  it("names the wildlife zones in the source's words, and nothing for a tour through none", async () => {
    const id = await idOf("snowshoe-tour", "rosalys");
    const answer = parse(await getTourDetails({ id, language: "en" }));
    expect(answer.tour.wildlife_zones).toMatchObject({
      in_season: [
        {
          kind: "federal game reserve",
          name: "Moléson (Nr. 2.00)",
          rule: "Zutrittsverbot abseits der eingezeichneten Wege, Leinenpflicht",
          binding: true,
          on_route_km: [[expect.any(Number), expect.any(Number)]],
        },
      ],
      out_of_season: [{ kind: "rest zone", name: "Les Rosalys (Nr. 1.0)" }],
      map_url: expect.stringContaining("lang=en"),
      note: expect.stringContaining("VD, ZH are missing"),
    });
    expect(answer.sources).toContainEqual(
      expect.objectContaining({ name: "BAFU und Kantone", stated: ["wildlife_zones"] }),
    );
    const french = parse(await getTourDetails({ id, language: "fr" }));
    expect(french.tour.wildlife_zones.in_season[0].rule).toMatch(/^Accès interdit/);
    const ski = parse(await getTourDetails({ id: await idOf("ski-tour", "badus") }));
    expect(ski.tour).not.toHaveProperty("wildlife_zones");
  });

  it("has the stages before and after a tour", async () => {
    const answer = parse(await getTourDetails({ id: await idOf("hike", "pazolastock") }));
    expect(answer.tour).toMatchObject({ next_stages_total: 1, next_stages: [{ id: expect.any(Number) }] });
    const [{ id }] = answer.tour.next_stages;
    const next = parse(await getTourDetails({ id }));
    expect(next.tour.previous_stages.map((stage: { id: number }) => stage.id)).toContain(answer.tour.id);
  });

  it("has the way home from a stop on the way, or the timetable on a day without travel times", async () => {
    const id = await idOf("hike", "pazolastock");
    const stopOn = async (date: string) =>
      parse(await getTourDetails({ id, date, language: "en" })).tour.waypoints.find(
        ({ name }: { name: string }) => name === "Badushütte",
      ).stop_on_the_way;
    expect(await stopOn("2026-12-15")).toMatchObject({
      name: "Les Paccots",
      back: { from: "Les Paccots", to: "Zürich HB", minutes: expect.any(Number) },
    });
    expect(await stopOn("2027-02-01")).toEqual({
      name: "Les Paccots",
      back: null,
      timetable_url: "https://www.sbb.ch/en?stops=Les+Paccots_I8501007%7EZ%C3%BCrich+HB_I8503000&day=2027-02-01",
    });
  });

  it("answers an unknown id with an error", async () => {
    expect(errorOf(await getTourDetails({ id: 999_999 }))).toContain("no tour with this id");
  });
});

describe("the language asked for", () => {
  const search = { ...EVERY, activity: "snowshoe-tour", text: "rosalys" };

  it("is that of titles and pages, and the search finds the title in it", async () => {
    const french = parse(await searchTours({ ...search, text: "des rosalys", language: "fr" }));
    expect(french.tours).toMatchObject([
      { title: "Crête du Moléson: Des Rosalys", title_language: "fr", source: "swisstopo / SAC" },
    ]);
    expect(french.tours[0].page_url).toContain("https://gipfelfenster.vercel.app/fr/tour/");
    expect(french.tours[0].source_url).toContain("https://www.sac-cas.ch/fr/");
    expect(french.sources).toContainEqual(
      expect.objectContaining({ name: "swisstopo / SAC", url: french.tours[0].source_url }),
    );
    expect(french.search_url).toContain("https://gipfelfenster.vercel.app/fr?");
  });

  it("leaves a title its source has no other of, and names its language", async () => {
    const [tour] = parse(await searchTours({ ...search, language: "it" })).tours;
    expect(tour).toMatchObject({ title: "Crête du Moléson: Von Les Rosalys", title_language: "de" });
  });

  it("is German for titles, grades and pages when none is given", async () => {
    const [tour] = parse(await searchTours(search)).tours;
    expect(tour).toMatchObject({ title: "Crête du Moléson: Von Les Rosalys", title_language: "de" });
    expect(tour.source_url).toContain("https://www.sac-cas.ch/de/");
  });

  it("has the grade letters of the language, and takes them in any", async () => {
    const ski = { ...EVERY, activity: "ski-tour", text: "badus" };
    const gradeOf = async (args: object) => parse(await searchTours({ ...ski, ...args })).tours[0]?.grade;
    expect(await gradeOf({})).toBe("WS+");
    expect(await gradeOf({ language: "fr", grade_min: "PD", grade_max: "PD" })).toBe("PD+");
    expect(await gradeOf({ grade_min: "PD", grade_max: "WS" })).toBe("WS+");
    expect(await gradeOf({ grade_min: "MD" })).toBeUndefined();
    const [activity] = parse(getReferenceData({ language: "it" })).activities.filter(
      ({ value }: { value: string }) => value === "ski-tour",
    );
    expect(activity.grades).toEqual(["F", "PD", "AD", "D", "MD", "ED", "EX"]);
  });

  it("is that of a tour's links too", async () => {
    const { tour } = parse(await getTourDetails({ id: await idOf("ski-tour", "badus"), language: "it" }));
    expect(tour.journeys.there.timetable_url).toMatch(/^https:\/\/www\.sbb\.ch\/it\?/);
    const urls = tour.waypoints.flatMap((point: Record<string, unknown>) => point.forecast_url ?? []);
    expect(urls.length).toBeGreaterThan(0);
    expect(urls.join()).not.toContain("meteoswiss");
    const ride = parse(await getTourDetails({ id: await idOf("mountain-bike-tour", "furka"), language: "fr" }));
    expect(ride.tour.gpx_url).toMatch(/\/gpx\?lang=fr$/);
    expect(ride.tour.title_language).toBeUndefined();
  });
});

describe("getReferenceData", () => {
  it("lists every activity search_tours takes, with grades it takes, and the licenses", async () => {
    const { activities, sources } = parse(getReferenceData());
    expect(activities.map(({ value }: { value: string }) => value)).toEqual(
      ACTIVITIES.map((activity) => ACTIVITY_SLUG[activity]),
    );
    for (const { value, grades } of activities) {
      parse(await searchTours({ activity: value, grade_min: grades[0], grade_max: grades.at(-1) }));
    }
    expect(sources.every(({ license }: { license: { url: string } }) => license.url.startsWith("https://"))).toBe(true);
  });
});
