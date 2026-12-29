import { distanceKm } from "../geo";
import type { ImportedLeg, ImportedPlace } from "./imported";
import type { LinePoint } from "./line";
import { namedEnd, waypointsAlong, type NamedPlaces } from "./named-places";

type SignpostedCourse = Pick<ImportedLeg, "routeType" | "accessPoints" | "points" | "waypointOrder" | "line">;

/**
 * Where a signposted route goes. Its source has a line from the start to the end and names only these two (`from`,
 * `to`); what lies between is read from the line. It is a loop when its ends are less than `loopGapKm` apart.
 */
export function signpostedCourse(
  externalId: string,
  { line, from, to, loopGapKm }: { line: LinePoint[]; from: string; to: string; loopGapKm: number },
  places: NamedPlaces,
): SignpostedCourse {
  const [first, last] = [line[0], line.at(-1)];
  if (!first || !last) {
    throw new Error(`Route ${externalId} has an empty line`);
  }
  const place = (id: string, name: string, { lon, lat, elevationM }: LinePoint): ImportedPlace => ({
    externalId: `${externalId}-${id}`,
    name,
    elevationM,
    position: { lon, lat },
  });
  const isLoop = distanceKm(first, last) < loopGapKm;
  const start = namedEnd(place("start", from, first), places);
  const end = namedEnd(place("end", to, last), places);
  const accessPoints = isLoop ? [start] : [start, end];
  const points = waypointsAlong(line, [start, end], places).map(({ point }) => point);
  return {
    routeType: isLoop ? "round-trip" : "traverse",
    accessPoints,
    points,
    waypointOrder: {
      externalIds: [start, ...points, ...(isLoop ? [] : [end])].map((waypoint) => waypoint.externalId),
      method: "line",
    },
    line,
  };
}
