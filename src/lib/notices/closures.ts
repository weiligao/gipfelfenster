import type { LonLat } from "../geo";
import { NoticeLines, type Stretch } from "./crossing";
import type { NoticeTour } from "./tour";
import type { Translated } from "./translated";

/**
 * Closed trails along a tour. They are shown and never rated. Some are closed on workdays only or have a way around,
 * which only the notice's text says, so a list that leaves tours out for one (`blocksTour`) can be told not to.
 */

/** Whose signposted network a closure is on. */
export type TrailNetwork = "hiking" | "mountain-bike" | "cycling";

/** A closure in the source's words, in one language. */
export interface ClosureTexts {
  title: string;
  reason: string;
  /** Mostly a range, but also "bis auf Weiteres". */
  dates: string;
  text: string | null;
  /** The notice's own document or page. */
  url: string | null;
}

/** A closed stretch of the network, as the source states it. */
export interface Closure {
  network: TrailNetwork;
  hasDetour: boolean;
  /** The first and last day (YYYY-MM-DD); null when the source describes them in words. */
  period: { from: string; to: string } | null;
  texts: Translated<ClosureTexts>;
  /** The closure on the federal map. */
  mapUrl: string;
}

/** A closure with its line. */
export interface ClosedTrail {
  key: string;
  closure: Closure;
  line: readonly LonLat[];
}

/** Which part of a tour a closure is on: stretches of its line, or without one the waypoints at the closed trail. */
interface ClosedPart {
  stretches: Stretch[];
  waypoints: string[];
}

/** One run's closures, as stored (`trail_closures`). */
export interface TrailClosures {
  /** Only those on a tour. */
  closures: Record<string, Closure>;
  /** Tour (leg ID) → its closures; tours without any are missing. */
  tours: Record<string, ({ key: string } & ClosedPart)[]>;
}

/** A tour to look for closures on; its waypoints are compared only without a line. */
export type ClosureTour = NoticeTour & { networks: readonly TrailNetwork[] };

/** A closure on a tour. */
export type TourClosure = Closure & ClosedPart;

/**
 * Whether a closure leaves no way to do the tour: on its line, and no detour is reported. Without a line only a waypoint
 * is near the closed trail, which the tour may not use: on 1 January 2027 that was so for 40 of 43 such rock climbs.
 */
export const blocksTour = ({ hasDetour, stretches }: TourClosure) => !hasDetour && stretches.length > 0;

/** The closures on each tour. */
export function matchClosures(tours: readonly ClosureTour[], trails: readonly ClosedTrail[]): TrailClosures {
  const byKey = new Map(trails.map((trail) => [trail.key, trail.closure]));
  const lines = new NoticeLines(trails.map(({ key, line }) => [key, line]));
  const matched: TrailClosures = { closures: {}, tours: {} };
  for (const { id, networks, line, waypoints } of tours) {
    const parts = new Map<string, ClosedPart>();
    if (line) {
      lines.along(line).forEach((stretches, key) => parts.set(key, { stretches, waypoints: [] }));
    } else {
      for (const waypoint of waypoints) {
        for (const key of lines.at(waypoint)) {
          parts.set(key, { stretches: [], waypoints: [...(parts.get(key)?.waypoints ?? []), waypoint.name] });
        }
      }
    }
    const own = [...parts].flatMap(([key, part]) => {
      const closure = byKey.get(key);
      return closure && networks.includes(closure.network) ? [{ key, closure, part }] : [];
    });
    if (own.length > 0) {
      // Along the tour.
      own.sort((a, b) => (a.part.stretches[0]?.fromKm ?? 0) - (b.part.stretches[0]?.fromKm ?? 0));
      matched.tours[String(id)] = own.map(({ key, part }) => ({ key, ...part }));
      own.forEach(({ key, closure }) => {
        matched.closures[key] = closure;
      });
    }
  }
  return matched;
}

/**
 * A tour's closures on `date` (YYYY-MM-DD): all but those whose stated days don't include it. The source splits some into
 * several stretches with the same texts; they become one.
 */
export function closuresOn({ closures, tours }: TrailClosures, tourId: number, date: string): TourClosure[] {
  const found = new Map<string, TourClosure>();
  for (const { key, stretches, waypoints } of tours[String(tourId)] ?? []) {
    const closure = closures[key];
    if (closure && (!closure.period || (closure.period.from <= date && date <= closure.period.to))) {
      const words = JSON.stringify([closure.hasDetour, closure.texts]);
      const same = found.get(words);
      found.set(words, {
        ...(same ?? closure),
        stretches: [...(same?.stretches ?? []), ...stretches],
        waypoints: [...new Set([...(same?.waypoints ?? []), ...waypoints])],
      });
    }
  }
  return [...found.values()];
}
