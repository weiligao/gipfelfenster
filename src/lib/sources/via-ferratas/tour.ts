import type { LonLat } from "../../geo";
import { viaFerrataGrade } from "../../grades";
import { gradeRecordId, type FerrataGrade } from "../../tours/ferrata-grade";
import type { ImportedLeg } from "../../tours/imported";
import type { LinePoint } from "../../tours/line";
import { mapPage } from "../../tours/map-page";
import { namedEnd, UNNAMED, waypointsAlong, type NamedPlaces } from "../../tours/named-places";
import { UNKNOWN_LANGUAGE } from "../../tours/titles";
import type { GradedFerrata } from "../openstreetmap/via-ferratas";
import { gradesOf, hardest, joined, knownAs, type Ferrata, type KnownFerrata } from "./ferrata";

/** The layer on geo.admin.ch with the via ferratas, among all roads. */
export const ROADS_LAYER = "ch.swisstopo.swisstlm3d-strassen";

/** A grade for a tour, by the ID of its record (`gradeRecordId`). */
interface TourGrade {
  id: string;
  grade: FerrataGrade;
}

export interface FerrataPlan {
  /** Those Camptocamp doesn't have, each with a grade. */
  added: { ferrata: Ferrata; line: LonLat[]; grade: FerrataGrade }[];
  /** The grades of Camptocamp's that have none there. */
  filled: TourGrade[];
  /** How many of swisstopo's OpenStreetMap grades, whether Camptocamp has them or not. */
  graded: number;
  /** Their names: neither Camptocamp nor OpenStreetMap says how hard they are. */
  ungraded: string[];
}

function toGrade({ level, scale, url }: GradedFerrata): FerrataGrade {
  const grade = viaFerrataGrade(`K${level}`);
  if (!grade) {
    throw new Error(`${url} has an unknown grade: ${scale}`);
  }
  return { label: grade.label, original: scale, rank: grade.rank, url };
}

/** Which via ferratas to add to Camptocamp's, and which of Camptocamp's get a grade. */
export function planFerratas(
  ferratas: readonly Ferrata[],
  osm: readonly GradedFerrata[],
  camptocamp: readonly KnownFerrata[],
): FerrataPlan {
  const entries = gradesOf(ferratas, osm);
  const plan: FerrataPlan = { added: [], filled: [], graded: 0, ungraded: [] };
  const filled = new Map<string, GradedFerrata>();
  for (const ferrata of ferratas) {
    const own = entries.get(ferrata.id) ?? [];
    const best = hardest(own);
    plan.graded += best ? 1 : 0;
    const names = [ferrata.name, ...own.flatMap(({ name }) => name ?? [])];
    const known = knownAs(ferrata, names, camptocamp);
    if (known.length === 0) {
      if (best) {
        plan.added.push({ ferrata, line: joined(ferrata), grade: toGrade(best) });
      } else {
        plan.ungraded.push(ferrata.name);
      }
    }
    for (const { externalId, hasGrade } of known) {
      const others = filled.get(externalId);
      if (best && !hasGrade && (!others || others.level < best.level)) {
        filled.set(externalId, best);
      }
    }
  }
  plan.filled = [...filled].map(([id, best]) => ({ id: gradeRecordId("camptocamp", id), grade: toGrade(best) }));
  return plan;
}

/**
 * A via ferrata as a tour. Only the secured part is known: it starts at its foot, the lower end, and the way there, the
 * way down and the ascent are unknown. `elevations` are those of the line's vertices.
 */
export function ferrataLeg(
  { ferrata: { id, name }, line }: Pick<FerrataPlan["added"][number], "ferrata" | "line">,
  elevations: readonly (number | null | undefined)[],
  places: NamedPlaces,
): ImportedLeg {
  const drawn = line.map((vertex, i): LinePoint => {
    const elevationM = elevations[i];
    if (typeof elevationM !== "number") {
      throw new Error(`${name} is outside swisstopo's elevation model`);
    }
    return { ...vertex, elevationM };
  });
  const elevationAt = (index: number) => drawn.at(index)?.elevationM ?? 0;
  const upward = elevationAt(0) <= elevationAt(-1) ? drawn : drawn.toReversed();
  const [foot] = upward;
  if (!foot) {
    throw new Error(`${name} has an empty line`);
  }
  const start = namedEnd(
    {
      externalId: `${id}-start`,
      name: UNNAMED.start,
      elevationM: foot.elevationM,
      position: { lon: foot.lon, lat: foot.lat },
    },
    places,
  );
  const points = waypointsAlong(upward, [start], places).map(({ point }) => point);
  return {
    source: "via_ferratas",
    record: { kind: "ferrata", externalId: id },
    activity: "via_ferrata",
    title: name,
    lang: UNKNOWN_LANGUAGE,
    url: mapPage(line, ROADS_LAYER),
    routeType: "round-trip",
    oneWay: false,
    accessPoints: [start],
    points,
    waypointOrder: { externalIds: [start, ...points].map(({ externalId }) => externalId), method: "line" },
    line: upward,
    ascentM: null,
    descentM: null,
    highestPointM: Math.round(Math.max(...upward.map(({ elevationM }) => elevationM ?? 0))),
    aspects: [],
    // OpenStreetMap's, in a record of its own.
    grade: null,
  };
}
