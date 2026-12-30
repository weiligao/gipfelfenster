import { describe, expect, it } from "vitest";
import type { TourGeometry } from "@/lib/tours/summary";
import { waypointFeatures } from "./waypoints";

const at = (kind: TourGeometry["waypoints"][number]["kind"], end: "both" | null = null) => ({
  name: kind,
  kind,
  end,
  elevationM: null,
  position: { lon: 8, lat: 46 },
});

describe("waypointFeatures", () => {
  it("gives each waypoint the icon of its kind in the route's color, the ends' and the summits' first", () => {
    const features = waypointFeatures(
      { line: null, waypoints: [at("hut"), at("summit"), at("stop", "both")] },
      "#440099",
    );
    expect(features.map(({ properties }) => properties.icon)).toEqual([
      "waypoint-hut-#440099",
      "waypoint-summit-#440099",
      "waypoint-stop-#440099",
    ]);
    const [hut = 0, summit = 0, stop = 0] = features.map(({ properties }) => properties.rank);
    expect(stop).toBeLessThan(summit);
    expect(summit).toBeLessThan(hut);
  });
});
