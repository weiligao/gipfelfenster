import { lonLatToLv95, type LonLat } from "../geo";
import { simplifyLine } from "../tours/line";
import { SWISSTOPO_MAP } from "../tours/sources";
import type { Polygon } from "../polygon";
import { NoticeAreas, type AreaPart } from "./crossing";
import type { NoticeTour } from "./tour";

/**
 * Wildlife rest zones and federal game reserves a tour on snow leads through. They are shown in the source's words,
 * never rated, and no tour is hidden for one: many lead through a zone on a route that is open there, which the data
 * doesn't say of roads and winter trails.
 */

/** The languages the source has its rules in. */
export type SourceLanguage = "de" | "fr" | "it";

export interface WildlifeZone {
  kind: "rest-zone" | "reserve";
  name: string;
  rule: Record<SourceLanguage, string>;
  /** Binding by law, or only recommended. */
  isBinding: boolean;
  /** As the source writes it: mostly a range, but also "16.12. bis Ende Skisaison". */
  season: string;
  /** The first and last day of each year (MM-DD), also across New Year; null when the source describes them in words. */
  period: { from: string; to: string } | null;
  /** More on the rule, only in the canton's language. */
  extra: string | null;
  /** The language of the season and of `extra`. */
  lang: SourceLanguage;
  /** The canton's page or document on the zone; most have none. */
  url: string | null;
  outline: Polygon[];
}

/** One run's zones, as stored (`wildlife_zones`). */
export interface WildlifeNotices {
  /** Only those on a tour. */
  zones: Record<string, WildlifeZone>;
  /** Tour (leg ID) → the zones it leads through; tours through none are missing. */
  tours: Record<string, ({ key: string } & AreaPart)[]>;
}

/** What the zones say about a tour on one day. */
export interface TourWildlife {
  /** Those in season, or whose season the source only describes. */
  zones: (WildlifeZone & AreaPart)[];
  /** The others. */
  outOfSeason: Pick<WildlifeZone, "kind" | "name" | "season">[];
  /** The zones on the federal map, which also has the ways through them. */
  mapUrl: string;
}

/** How far the stored outlines may be from the source's. */
const OUTLINE_TOLERANCE_M = 10;
/** About a meter. */
const rounded = (degrees: number) => Math.round(degrees * 1e5) / 1e5;

const simplified = (outline: readonly Polygon[]): Polygon[] =>
  outline
    .map((rings) =>
      rings
        .map((ring) =>
          simplifyLine(
            ring.map(([lon, lat]) => ({ lon, lat, elevationM: null })),
            OUTLINE_TOLERANCE_M,
          ).map(({ lon, lat }): [number, number] => [rounded(lon), rounded(lat)]),
        )
        // What is smaller than the tolerance has no area left.
        .filter((ring) => ring.length >= 4),
    )
    .filter((rings) => rings.length > 0);

/**
 * The zones on each tour. Only zones on a tour are kept, with simpler outlines for the map: compared with those, 25 more
 * of the SAC's 3,060 ski routes would touch a zone they pass beside (December 2026).
 */
export function matchWildlife(
  tours: readonly NoticeTour[],
  zones: Readonly<Record<string, WildlifeZone>>,
): WildlifeNotices {
  const areas = new NoticeAreas(Object.entries(zones).map(([key, { outline }]) => [key, outline] as const));
  const onTours = tours.map((tour) => [String(tour.id), areas.on(tour)] as const).filter(([, on]) => on.length > 0);
  const used = new Set(onTours.flatMap(([, on]) => on.map(({ key }) => key)));
  return {
    zones: Object.fromEntries(
      Object.entries(zones).flatMap(([key, zone]) =>
        used.has(key) ? [[key, { ...zone, outline: simplified(zone.outline) }]] : [],
      ),
    ),
    tours: Object.fromEntries(onTours),
  };
}

function isInSeason({ period }: WildlifeZone, date: string): boolean {
  if (period === null) {
    return true;
  }
  const day = date.slice("YYYY-".length);
  const [isAfterStart, isBeforeEnd] = [period.from <= day, day <= period.to];
  return period.from <= period.to ? isAfterStart && isBeforeEnd : isAfterStart || isBeforeEnd;
}

export const WILDLIFE_LAYERS = {
  "rest-zone": "ch.bafu.wrz-wildruhezonen_portal",
  reserve: "ch.bafu.wrz-jagdbanngebiete_select",
} as const satisfies Record<WildlifeZone["kind"], string>;

function mapPage(place: LonLat | null): string {
  const at = place ? `&center=${lonLatToLv95(place).map(Math.round).join(",")}&z=8` : "";
  const layers = Object.values(WILDLIFE_LAYERS).join(";");
  return `${SWISSTOPO_MAP}?lang=de${at}&topic=ech&layers=${layers}`;
}

/** What the zones say about a tour on `date` (YYYY-MM-DD); the map opens at `place`, or at Switzerland. */
export function wildlifeOn(
  { zones, tours }: WildlifeNotices,
  tourId: number,
  date: string,
  place: LonLat | null,
): TourWildlife {
  const on = (tours[String(tourId)] ?? []).flatMap(({ key, parts, waypoints }) => {
    const zone = zones[key];
    return zone ? [{ ...zone, parts, waypoints }] : [];
  });
  return {
    zones: on.filter((zone) => isInSeason(zone, date)),
    outOfSeason: on.filter((zone) => !isInSeason(zone, date)).map(({ kind, name, season }) => ({ kind, name, season })),
    mapUrl: mapPage(place),
  };
}
