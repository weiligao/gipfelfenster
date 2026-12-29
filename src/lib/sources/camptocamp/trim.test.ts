import { describe, expect, it } from "vitest";
import { mapRoute } from "./route";
import route48889 from "./fixtures/route-48889.json";
import { hasOtherTitles, trimRoute } from "./trim";
import { NamedPlaces } from "../../tours/named-places";

/** Without swisstopo's names, a route has Camptocamp's waypoints. */
const NO_NAMES = new NamedPlaces([]);

// A made-up record in the shape Camptocamp returns, with the fields that must never be stored.
const raw = {
  ...route48889,
  version: 7,
  protected: false,
  quality: "fine",
  geometry: { geom: route48889.geometry.geom, geom_detail: '{"type": "LineString"}', version: 3 },
  locales: [
    {
      lang: "de",
      title: "Beispielhorn",
      title_prefix: "Beispiel",
      description: "Long text",
      version: 4,
      topic_id: 99,
    },
    { lang: "fr", title: "Exemple" },
  ],
  associations: {
    waypoints: route48889.associations.waypoints.map((waypoint) => ({
      ...waypoint,
      version: 2,
      areas: [{ document_id: 14067 }],
      locales: [...waypoint.locales, { lang: "it", title: "Esempio" }],
    })),
    images: [{ document_id: 1, author: "Example Person", filename: "a.jpg" }],
    books: [{ document_id: 2, author: "Example Author" }],
    recent_outings: { documents: [{ document_id: 3, author: { name: "Example User", user_id: 42 } }] },
  },
  author: { user_id: 43, name: "Example Writer" },
};

describe("trimRoute", () => {
  it("keeps no outings, images, books, authors or user IDs", () => {
    const text = JSON.stringify(trimRoute(raw, NO_NAMES));
    for (const word of ["Example", "author", "user_id", "outing", "image", "book", "Long text"]) {
      expect(text).not.toContain(word);
    }
  });

  it("keeps the route's facts, versions, geometry and first locale", () => {
    const trimmed = trimRoute(raw, NO_NAMES);
    expect(trimmed).toMatchObject({
      document_id: 48889,
      version: 7,
      activities: route48889.activities,
      geometry: { geom: route48889.geometry.geom, geom_detail: '{"type": "LineString"}' },
      locales: [{ lang: "de", title: "Beispielhorn", title_prefix: "Beispiel" }],
    });
    expect(trimmed?.geometry).not.toHaveProperty("version");
    const [waypoint] = (trimmed?.associations as { waypoints: Record<string, unknown>[] }).waypoints;
    expect(waypoint).toEqual({
      document_id: route48889.associations.waypoints[0]?.document_id,
      version: 2,
      waypoint_type: route48889.associations.waypoints[0]?.waypoint_type,
      elevation: route48889.associations.waypoints[0]?.elevation,
      geometry: { geom: route48889.associations.waypoints[0]?.geometry.geom },
      locales: [route48889.associations.waypoints[0]?.locales[0]],
    });
  });

  it("keeps the titles in the site's languages, without the other texts", () => {
    const texts = { ...raw, locales: [...raw.locales, { lang: "es", title: "Ejemplo" }] };
    expect(trimRoute(raw, NO_NAMES, texts)?.titles).toEqual([
      { lang: "de", title: "Beispielhorn", title_prefix: "Beispiel" },
      { lang: "fr", title: "Exemple" },
    ]);
    expect(trimRoute(raw, NO_NAMES)).not.toHaveProperty("titles");
  });

  it("knows whether a route has titles in more of the site's languages", () => {
    expect(hasOtherTitles({ available_langs: ["fr", "de"] })).toBe(true);
    expect(hasOtherTitles({ available_langs: ["fr", "es"] })).toBe(false);
    expect(hasOtherTitles({})).toBe(false);
  });

  it("keeps whether there is a text, not the text", () => {
    const withText = (description: string | null) =>
      trimRoute({ ...raw, locales: [{ lang: "fr", title: "Accès pédestre", description }] }, NO_NAMES);
    expect(withText("Depuis le parking, suivre le sentier. ".repeat(4))).toMatchObject({ described: true });
    // Only a link to a page of general information, whatever its length.
    expect(withText(`[[articles/822764/fr|${"Info ".repeat(30)}]]`)).toMatchObject({ described: false });
    expect(withText(null)).toMatchObject({ described: false });
  });

  it("keeps the waypoints the text mentions, in its order; links to other routes don't count", () => {
    const [first, second] = raw.associations.waypoints;
    const [a, b] = [first, second].map((waypoint) => waypoint?.locales[0]?.title);
    const description = `[[routes/1/fr|${a}]] De ${b} à ${a}.`;
    expect(
      trimRoute({ ...raw, locales: [{ lang: "fr", title: "Exemple", description }] }, NO_NAMES)?.mentioned,
    ).toEqual([second?.document_id, first?.document_id]);
  });

  it("keeps whether the text comes back to the only access point", () => {
    const [waypoint] = raw.associations.waypoints;
    const access = (title: string) => ({ ...waypoint, waypoint_type: "access", locales: [{ lang: "fr", title }] });
    const returns = (description: string | null, ...waypoints: object[]) =>
      trimRoute(
        { ...raw, locales: [{ lang: "fr", title: "Exemple", description }], associations: { waypoints } },
        NO_NAMES,
      )?.returns;
    expect(returns("Descendre à Ferret.", access("Ferret"))).toBe(true);
    expect(returns("Descendre à Medels.", access("Ferret"))).toBe(false);
    expect(returns("Descendre à Ferret.", access("Ferret"), access("La Fouly"))).toBe(false);
    expect(returns("Descendre à Ferret.")).toBe(false);
    expect(returns(null, access("Ferret"))).toBe(false);
  });

  it("keeps swisstopo's name for where the ascent is counted from, if the text names it", () => {
    // Faulhorn: 520 m from First, while the tour starts in Grindelwald. Two places are at that elevation.
    const place = (id: string, name: string, elevationM: number, lat: number) => ({
      ...{ id, name, elevationM, kind: "lift" as const, position: { lon: 8.0, lat } },
    });
    const places = new NamedPlaces([
      place("1", "Egg", 2170, 46.655),
      place("2", "First (Grindelwald)", 2167, 46.66),
      place("3", "Grindelwald", 1030, 46.63),
    ]);
    const at = (id: number, type: string, elevation: number, lat: number) => {
      const y = 6_378_137 * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
      const geom = JSON.stringify({ type: "Point", coordinates: [(8 * Math.PI * 6_378_137) / 180, y] });
      return { document_id: id, waypoint_type: type, elevation, geometry: { geom }, locales: [] };
    };
    const startIn = (description: string, change: object = {}) =>
      trimRoute(
        {
          ...raw,
          ...{ elevation_max: 2681, elevation_min: 2167, height_diff_up: 520, ...change },
          locales: [{ lang: "de", title: "Über Bachsee", title_prefix: "Faulhorn", description }],
          associations: { waypoints: [at(1, "access", 1030, 46.63), at(2, "summit", 2681, 46.68)] },
        },
        places,
      )?.climb_start;
    expect(startIn("Mit der Gondelbahn auf First, dann zum Bachsee.")).toBe("First (Grindelwald)");
    expect(startIn("Von der Bergstation zum Bachsee.")).toBeNull();
    // Of another elevation than the route's lowest point, though the text names it.
    expect(startIn("Von Grindelwald zum Bachsee.")).toBeNull();
    // The ascent doesn't lead from the lowest point to the top.
    expect(startIn("Mit der Gondelbahn auf First.", { height_diff_up: 1650 })).toBeNull();
  });

  it("keeps every tour type's grade", () => {
    const grades = {
      hiking_rating: "T3",
      via_ferrata_rating: "K2",
      global_rating: "AD",
      rock_free_rating: "5c",
      ice_rating: "4+",
    };
    expect(trimRoute({ ...raw, ...grades }, NO_NAMES)).toMatchObject(grades);
  });

  it("maps to the same tours as the full record", () => {
    const asOf = "2026-12-13T00:00:00Z";
    expect(mapRoute(trimRoute(raw, NO_NAMES), NO_NAMES, asOf)).toEqual(
      mapRoute({ ...raw, locales: [raw.locales[0]] }, NO_NAMES, asOf),
    );
  });

  it("handles missing parts", () => {
    expect(trimRoute(null, NO_NAMES)).toBeNull();
    expect(trimRoute([1], NO_NAMES)).toBeNull();
    expect(trimRoute({ document_id: 1, associations: { waypoints: [null, { document_id: 2 }] } }, NO_NAMES)).toEqual({
      document_id: 1,
      described: false,
      returns: false,
      climb_start: null,
      mentioned: [],
      locales: [],
      associations: { waypoints: [{ document_id: 2, geometry: null, locales: [] }] },
    });
  });
});
