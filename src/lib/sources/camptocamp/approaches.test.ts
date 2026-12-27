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
});
