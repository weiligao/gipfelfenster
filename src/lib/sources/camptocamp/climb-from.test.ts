import { describe, expect, it } from "vitest";
import type { ImportedLeg } from "../../tours/imported";
import { NamedPlaces } from "../../tours/named-places";
import skiTour from "./fixtures/route-48889.json";
import viaFerrata from "./fixtures/route-1038906.json";
import { mapRoute } from "./route";

const [summit, access] = skiTour.associations.waypoints;

/** Where the ascent of a route is counted from, by default one that starts in the valley and has the hut at its lowest point. */
function climbFrom(
  route: object,
  waypoints: { id: number; type: string; name: string; elevation: number }[],
): ImportedLeg["climbFrom"] {
  const raw = {
    ...skiTour,
    ...{ elevation_max: 4027, elevation_min: 3030, height_diff_up: 1100, height_diff_down: 1100 },
    ...route,
    associations: {
      waypoints: [
        { ...summit, elevation: 4027 },
        { ...access, elevation: 1810 },
        ...waypoints.map(({ id, type, name, elevation }) => ({
          ...{ document_id: id, waypoint_type: type, elevation, locales: [{ lang: "de", title: name }] },
          // Apart from each other and the rest, so none is taken for another.
          geometry: { geom: JSON.stringify({ type: "Point", coordinates: [880_000 + id * 2000, 5_800_000] }) },
        })),
      ],
    },
  };
  const mapping = mapRoute(raw, new NamedPlaces([]), "2026-12-29T00:00:00Z");
  return mapping.ok ? mapping.tours[0]?.climbFrom : undefined;
}
const hut = (id: number, name: string, elevation: number) => ({ id, type: "hut", name, elevation });
const britannia = hut(1, "Britanniahütte SAC", 3030);

describe("where an ascent is counted from", () => {
  it("is the hut at the route's lowest point: the Bergseehütte's via ferrata", () => {
    const mapping = mapRoute(viaFerrata, new NamedPlaces([]), "2026-12-29T00:00:00Z");
    expect(mapping.ok && mapping.tours[0]).toMatchObject({
      ascentM: 239,
      climbFrom: { elevationM: 2357, name: "Bergseehütte", withLift: false },
    });
  });

  it("is nothing for an ascent that fits the start", () => {
    expect(climbFrom({ height_diff_up: 2200, elevation_min: 1810 }, [britannia])).toBeNull();
    expect(climbFrom({ height_diff_up: null }, [britannia])).toBeNull();
  });

  it("is the only hut if the route goes lower elsewhere, but not one below its lowest point", () => {
    expect(climbFrom({ elevation_min: 1500 }, [britannia])).toMatchObject({ elevationM: 3030, name: britannia.name });
    expect(climbFrom({ elevation_min: 3200, height_diff_up: 1000 }, [hut(1, "Tiefe Hütte", 3000)])).toEqual({
      elevationM: null,
      name: null,
      withLift: false,
    });
  });

  it("is the hut a traverse starts from, not the one where it ends", () => {
    const huts = [hut(1, "Cabane du Soir", 3020), hut(2, "Cabane du Matin", 3040)];
    const title = (text: string) => ({ locales: [{ lang: "fr", title: text }] });
    expect(climbFrom(title("Cabane du Matin → Cabane du Soir"), huts)?.name).toBe("Cabane du Matin");
    expect(climbFrom({ ...title("Traversée"), mentioned: [2, 1] }, huts)?.name).toBe("Cabane du Matin");
    // Neither the title nor the text says it: the elevation alone.
    expect(climbFrom(title("Traversée"), huts)).toEqual({ elevationM: 3030, name: null, withLift: false });
  });

  it("isn't where a traverse ends, though that is its lowest point: the Dammastock's from the Trifthütte", () => {
    const traverse = { route_types: ["traverse"], elevation_min: 2806, height_diff_up: 1200, height_diff_down: 1221 };
    const over = { ...traverse, locales: [{ lang: "de", title: "Tal → Oberes Ende" }] };
    const ends = [
      { id: 1, type: "access", name: "Tal", elevation: 1810 },
      { id: 60, type: "access", name: "Oberes Ende", elevation: 2806 },
    ];
    expect(climbFrom(over, ends)).toEqual({ elevationM: null, name: null, withLift: false });
    // Going the other way it is the start.
    const back = { ...over, locales: [{ lang: "de", title: "Oberes Ende → Tal" }] };
    expect(climbFrom(back, ends)).toMatchObject({ elevationM: 2806, name: "Oberes Ende" });
  });

  it("is the place its text names, and says whether a lift is used", () => {
    expect(climbFrom({ climb_start: "Plattjen", lift_access: true }, [])).toEqual({
      elevationM: 3030,
      name: "Plattjen",
      withLift: true,
    });
    expect(climbFrom({ elevation_min: null, lift_access: true }, [])).toEqual({
      elevationM: null,
      name: null,
      withLift: true,
    });
  });
});
