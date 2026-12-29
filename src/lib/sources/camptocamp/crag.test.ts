import { describe, expect, it } from "vitest";
import { NamedPlaces } from "../../tours/named-places";
import { readCrags } from "./crag";
import mauvoisinClimb from "./fixtures/route-1946758.json";
import climb from "./fixtures/route-1562829.json";
import described from "./fixtures/crag-1332009.json";
import withAccessPoint from "./fixtures/crag-277387.json";
import { cragsOfClimbsWithoutStart, mapRoute } from "./route";
import { trimCrag } from "./trim";

// Fixtures: Camptocamp's records (CC BY-SA 3.0) fetched in December 2026, trimmed. The text on the way to the crag is
// replaced by filler of the same length.

const [salvan] = withAccessPoint.associations.waypoints;
const other = { ...salvan, document_id: 5, locales: [{ lang: "fr", title: "Les Marécottes" }] };
const linked = (waypoints: object[], children: object[] = []) => ({
  ...withAccessPoint,
  associations: { waypoints, waypoint_children: children },
});
/** The climb's crag, as its page has it. */
const cragsOf = (raw: object) => readCrags([trimCrag(raw)]);
const SALVAN = String(withAccessPoint.document_id);
const DESCRIBED = { ...withAccessPoint, locales: [{ lang: "fr", title: "Salvan", access: "Texte. ".repeat(20) }] };

const legsOf = (route: object, crags = cragsOf(withAccessPoint)) => {
  const mapping = mapRoute(route, new NamedPlaces([]), "2026-12-29T03:00:00Z", crags);
  if (!mapping.ok) {
    throw new Error(mapping.reason);
  }
  return mapping;
};
const startsOf = (route: object, crags?: ReturnType<typeof cragsOf>) =>
  legsOf(route, crags).tours[0]?.accessPoints.map(({ externalId }) => externalId);

describe("trimCrag", () => {
  it("keeps the access points and the language of the description, never the text or a person", () => {
    const trimmed = trimCrag({
      ...described,
      version: 4,
      author: { name: "Example User", user_id: 42 },
      associations: { ...withAccessPoint.associations, recent_outings: { documents: [{ author: "Example User" }] } },
    });
    expect(trimmed).toEqual({
      document_id: 1332009,
      version: 4,
      access_lang: "fr",
      access_points: [
        {
          document_id: 277388,
          elevation: 930,
          geometry: { geom: expect.stringContaining("Point") },
          locales: [{ lang: "fr", title: "Salvan" }],
        },
      ],
    });
  });

  it("takes the German text before the French one, and none that says next to nothing", () => {
    const text = (lang: string, access: string | null) => ({ lang, title: "Fels", access });
    const long = "Texte. ".repeat(20);
    const langOf = (...locales: object[]) => trimCrag({ ...described, locales })?.access_lang;
    expect(langOf(text("sl", long), text("fr", long), text("de", long))).toBe("de");
    expect(langOf(text("de", "Kurz."), text("fr", long))).toBe("fr");
    expect(langOf(text("fr", `[[routes/9/fr/x|${long}]]`), text("de", null))).toBeNull();
  });

  it("copes with records of another shape", () => {
    expect(trimCrag(null)).toBeNull();
    expect(readCrags([null, trimCrag({ redirects_to: 5 })])).toEqual(new Map());
    expect(readCrags([trimCrag({ document_id: 1 })]).get("1")).toEqual({ approachUrl: null, start: null });
  });
});

describe("readCrags", () => {
  it("has a start only with exactly one access point, listed beside the crag or below it", () => {
    const startOf = (raw: object) => cragsOf(raw).get(SALVAN)?.start?.externalId;
    expect(startOf(withAccessPoint)).toBe("277388");
    expect(startOf(linked([], [salvan ?? {}]))).toBe("277388");
    expect(startOf(linked([salvan ?? {}], [salvan ?? {}]))).toBe("277388");
    expect(startOf(linked([salvan ?? {}, other]))).toBeUndefined();
    expect(startOf(linked([]))).toBeUndefined();
    expect(startOf(linked([{ ...salvan, geometry: null }, other]))).toBeUndefined();
  });

  it("links the page only where it describes the way", () => {
    expect(cragsOf(described).get("1332009")?.approachUrl).toBe("https://www.camptocamp.org/waypoints/1332009/fr");
    expect(cragsOf(withAccessPoint).get(SALVAN)?.approachUrl).toBeNull();
  });
});

describe("a climb at a crag", () => {
  const line = JSON.stringify({
    type: "LineString",
    coordinates: [
      [781_000, 5_800_000],
      [781_500, 5_801_000],
    ],
  });

  it("starts at the crag's only access point", () => {
    expect(startsOf(climb)).toEqual(["277388"]);
    expect(legsOf(climb).startFromCrag).toBe(true);
    // As before with several or none: at the crag.
    expect(startsOf(climb, cragsOf(linked([salvan ?? {}, other])))).toEqual([SALVAN]);
    expect(startsOf(climb, cragsOf(linked([])))).toEqual([SALVAN]);
    expect(legsOf(climb, cragsOf(linked([]))).startFromCrag).toBe(false);
  });

  it("starts at the access point one of its crags has, not at the other crag", () => {
    const [crag] = climb.associations.waypoints;
    const atTwo = { ...climb, associations: { waypoints: [{ ...crag, document_id: 6 }, crag] } };
    expect(startsOf(atTwo)).toEqual(["277388"]);
  });

  it("keeps a start of its own, and gets no link then", () => {
    const [crag] = climb.associations.waypoints;
    const [mauvoisin] = mauvoisinClimb.associations.waypoints;
    const stated = { ...climb, associations: { waypoints: [crag, mauvoisin] } };
    const drawn = { ...climb, geometry: { ...climb.geometry, geom_detail: line } };
    expect(startsOf(stated, cragsOf(DESCRIBED))).toEqual([String(mauvoisin?.document_id)]);
    expect(startsOf(drawn, cragsOf(DESCRIBED))).toEqual(["1562829-start"]);
    for (const route of [stated, drawn]) {
      expect(legsOf(route, cragsOf(DESCRIBED))).toMatchObject({ startFromCrag: false, tours: [{ approachUrl: null }] });
    }
  });

  it("links the crag's page as its approach, but not from another tour type", () => {
    const page = `https://www.camptocamp.org/waypoints/${SALVAN}/fr`;
    const { tours } = legsOf({ ...climb, activities: ["hiking", "rock_climbing"] }, cragsOf(DESCRIBED));
    expect(tours.map(({ activity, approachUrl }) => [activity, approachUrl])).toEqual([
      ["hiking", null],
      ["rock_climbing", page],
    ]);
  });

  it("asks for the crags of climbs without a start only, in the newest version a route knows", () => {
    const [crag] = climb.associations.waypoints;
    const [access] = mauvoisinClimb.associations.waypoints;
    const at = (id: number, version: number, more: object[] = [], change: object = {}) => ({
      ...climb,
      associations: { waypoints: [{ ...crag, document_id: id, version }, ...more] },
      ...change,
    });
    const crags = cragsOfClimbsWithoutStart([
      at(1, 3),
      at(1, 4),
      at(1, 2),
      at(2, 1, [access ?? {}]),
      at(3, 1, [], { activities: ["hiking"] }),
      at(4, 1, [], { geometry: { geom_detail: line } }),
      null,
    ]);
    expect(crags).toEqual(new Map([[1, 4]]));
  });
});
