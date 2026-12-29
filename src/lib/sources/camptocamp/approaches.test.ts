import { describe, expect, it } from "vitest";
import { NamedPlaces } from "../../tours/named-places";
import { toursWithApproaches } from "./approaches";
import climb from "./fixtures/route-1946758.json";
import { mapRoute } from "./route";

const [access] = climb.associations.waypoints;
const at = (crag: number, change: object) =>
  mapRoute(
    {
      ...climb,
      associations: { waypoints: [access, { ...access, document_id: crag, waypoint_type: "climbing_outdoor" }] },
      ...change,
    },
    new NamedPlaces([]),
    "2026-12-27T00:00:00Z",
  );
const page = "https://www.camptocamp.org/waypoints/7/fr";
/** A climb without a start at crag 7, whose own page describes the way. */
const withPage = mapRoute(
  {
    ...climb,
    document_id: 4,
    associations: { waypoints: [{ ...access, document_id: 7, waypoint_type: "climbing_outdoor" }] },
  },
  new NamedPlaces([]),
  "2026-12-27T00:00:00Z",
  new Map([["7", { approachUrl: page, start: null }]]),
);
const walk = at(7, { document_id: 9, described: true, locales: [{ lang: "fr", title: "Accès pédestre" }] });

describe("toursWithApproaches", () => {
  it("links the climbs at the same crag, and no other tour", () => {
    const tours = toursWithApproaches([
      at(7, { document_id: 1 }),
      at(8, { document_id: 2 }),
      walk,
      at(7, { document_id: 3, activities: ["hiking"] }),
    ]);
    expect(tours.map(({ record, approachUrl }) => [record.externalId, approachUrl])).toEqual([
      ["1", "https://www.camptocamp.org/routes/9/fr"],
      ["2", null],
      ["3", null],
    ]);
  });

  it("links the crag's own page only where the approach has no entry of its own", () => {
    expect(toursWithApproaches([withPage]).map(({ approachUrl }) => approachUrl)).toEqual([page]);
    expect(toursWithApproaches([withPage, walk]).map(({ approachUrl }) => approachUrl)).toEqual([
      "https://www.camptocamp.org/routes/9/fr",
    ]);
  });
});
