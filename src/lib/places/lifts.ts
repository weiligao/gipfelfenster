import { distanceKm, type LonLat } from "../geo";
import { LIFT_COMPANY_WEBSITES } from "./lift-companies";
import type { LIFT_LINK_SOURCES } from "./links";

/** Which website a lift gets: its own, or else that of the company that runs it. */

/** A lift's stop in the official list of stops. */
export interface LiftStop {
  /** Swiss stop number, the timetable's. */
  id: string;
  /** The number of the company that runs it. */
  company: string;
  position: LonLat;
}

/** One end of a lift, or its station, with a website in OpenStreetMap. */
export interface LiftWebsite {
  position: LonLat;
  url: string;
}

/** swisstopo's point for a station and the official stop are this near. */
const SAME_STOP_KM = 0.2;
/** So are they and a lift's end in OpenStreetMap; the names don't help: one has the place's, the other the lift's. */
const SAME_LIFT_KM = 0.15;

function nearest<Entry extends { position: LonLat }>(
  position: LonLat,
  entries: readonly Entry[],
  km: number,
): Entry | null {
  let found: Entry | null = null;
  let within = km;
  for (const entry of entries) {
    const away = distanceKm(position, entry.position);
    if (away <= within) {
      found = entry;
      within = away;
    }
  }
  return found;
}

/**
 * ALVS, the number that the villages' cable cars in Valais share, from Dorénaz to Bellwald: each has its own website,
 * so what is known of one says nothing about the others.
 */
const SHARED_NUMBER = "830";

/** The value most of a company's lifts have. */
function byCompany(pairs: readonly { company: string; url: string }[]): Map<string, string> {
  const counts = new Map<string, Map<string, number>>();
  for (const { company, url } of pairs) {
    if (company === SHARED_NUMBER) {
      continue;
    }
    const urls = counts.get(company) ?? new Map<string, number>();
    urls.set(url, (urls.get(url) ?? 0) + 1);
    counts.set(company, urls);
  }
  return new Map([...counts].map(([company, urls]) => [company, [...urls].reduce((a, b) => (b[1] > a[1] ? b : a))[0]]));
}

export interface LiftSources {
  stops: readonly LiftStop[];
  openStreetMap: readonly LiftWebsite[];
  /** The website of the company that serves a lift's stop in the timetable, by stop number. */
  timetable: ReadonlyMap<string, string>;
}

/**
 * Each source's website for the lifts, by their ID: of the lift itself, or what the source has for another lift of the
 * same company. In OpenStreetMap that can be a page about the other lift, so it is that site's home page.
 */
export function liftWebsites<Id extends number | string>(
  lifts: readonly { id: Id; position: LonLat }[],
  { stops, openStreetMap, timetable }: LiftSources,
): Record<(typeof LIFT_LINK_SOURCES)[number], Map<Id, string>> {
  const found = lifts.map(({ id, position }) => ({
    id,
    stop: nearest(position, stops, SAME_STOP_KM),
    own: nearest(position, openStreetMap, SAME_LIFT_KM)?.url,
  }));
  const homepages = byCompany(
    found.flatMap(({ stop, own }) => (stop && own ? [{ company: stop.company, url: `${new URL(own).origin}/` }] : [])),
  );
  const inTimetable = byCompany(
    stops.flatMap(({ id, company }) => {
      const url = timetable.get(id);
      return url ? [{ company, url }] : [];
    }),
  );
  const websites = (of: (lift: (typeof found)[number]) => string | undefined) =>
    new Map(
      found.flatMap((lift): [Id, string][] => {
        const url = of(lift);
        return url ? [[lift.id, url]] : [];
      }),
    );
  return {
    openstreetmap: websites(({ own, stop }) => own ?? (stop ? homepages.get(stop.company) : undefined)),
    timetable: websites(({ stop }) => (stop ? (timetable.get(stop.id) ?? inTimetable.get(stop.company)) : undefined)),
    "by-hand": websites(({ stop }) => (stop ? LIFT_COMPANY_WEBSITES[stop.company] : undefined)),
  };
}
