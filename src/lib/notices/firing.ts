import type { Locale } from "../i18n";
import { NoticeAreas, type Inside, type Polygon } from "./crossing";
import type { NoticeTour } from "./tour";

/**
 * Days with firing in the danger zones a tour leads through. They are shown, never rated, and no tour is hidden for one:
 * the notice says when and where one may pass, often in breaks.
 */

/** A danger zone of a firing range, with the days that have firing. */
export interface FiringZone {
  range: string;
  zone: string;
  outline: Polygon[];
  /** The range's page, with all its notices. */
  page: Record<Locale, string>;
  /** Day (YYYY-MM-DD) → its firing times; days without firing are missing. */
  days: Record<string, FiringDay>;
}

export interface FiringDay {
  times: { from: string; to: string }[];
  /** The notice as a PDF; a few have none, and the range's page still lists the day. */
  notice: Record<Locale, string> | null;
}

/** What the source has on one day. */
export interface FiringZones {
  zones: Record<string, FiringZone>;
  /** The last day the notices cover. */
  until: string;
}

/** Which part of a tour is in a zone: parts of its line, or without one there the waypoints inside. */
interface ZonePart {
  parts: Inside[];
  waypoints: string[];
}

/** One run's notices, as stored (`firing_notices`). */
export interface FiringNotices extends FiringZones {
  /** Tour (leg ID) → the zones it leads through; tours through none are missing. */
  tours: Record<string, ({ key: string } & ZonePart)[]>;
}

/** Firing in a zone on a tour, on one day. */
export type ZoneFiring = Omit<FiringZone, "days"> & FiringDay & ZonePart;

/** What the notices say about a tour on one day. */
export interface TourFiring {
  /** The ranges whose danger zones it leads through, with or without firing that day. */
  ranges: { name: string; page: Record<Locale, string> }[];
  /** Whether the notices for the day are out yet. */
  isPublished: boolean;
  firing: ZoneFiring[];
}

/** The danger zones on each tour. Only zones on a tour are kept. */
export function matchFiring(tours: readonly NoticeTour[], { zones, until }: FiringZones): FiringNotices {
  const areas = new NoticeAreas(Object.entries(zones).map(([key, { outline }]) => [key, outline] as const));
  const matched: FiringNotices = { zones: {}, until, tours: {} };
  for (const { id, line, waypoints } of tours) {
    const found = new Map<string, ZonePart>();
    areas.along(line ?? []).forEach((parts, key) => found.set(key, { parts, waypoints: [] }));
    for (const waypoint of waypoints) {
      for (const key of areas.at(waypoint)) {
        const known = found.get(key);
        // The line's kilometers already say where.
        if (!known?.parts.length) {
          found.set(key, { parts: [], waypoints: [...(known?.waypoints ?? []), waypoint.name] });
        }
      }
    }
    if (found.size > 0) {
      matched.tours[String(id)] = [...found]
        .map(([key, part]) => ({ key, ...part }))
        .sort((a, b) => (a.parts[0]?.fromKm ?? 0) - (b.parts[0]?.fromKm ?? 0));
      for (const key of found.keys()) {
        const zone = zones[key];
        if (zone) {
          matched.zones[key] = zone;
        }
      }
    }
  }
  return matched;
}

/** What the notices say about a tour on `date` (YYYY-MM-DD). */
export function firingOn({ zones, until, tours }: FiringNotices, tourId: number, date: string): TourFiring {
  const ranges = new Map<string, TourFiring["ranges"][number]>();
  const firing: ZoneFiring[] = [];
  for (const { key, parts, waypoints } of tours[String(tourId)] ?? []) {
    const zone = zones[key];
    if (zone) {
      const { days, ...rest } = zone;
      ranges.set(zone.page.de, { name: zone.range, page: zone.page });
      const day = days[date];
      if (day) {
        firing.push({ ...rest, ...day, parts, waypoints });
      }
    }
  }
  return { ranges: [...ranges.values()], isPublished: date <= until, firing };
}
