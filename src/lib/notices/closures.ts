import type { LonLat } from "../geo";
import type { Locale } from "../i18n";
import { NoticeLines, type Stretch } from "./crossing";

/**
 * Closed trails along a tour. They are shown, never rated, and no tour is hidden for one: some are closed on workdays
 * only or have a way around, which only the notice's text says.
 */

/** Whose signposted network a closure is on. */
export type TrailNetwork = "hiking" | "mountain-bike";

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
  texts: Record<Locale, ClosureTexts>;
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

/** A tour to look for closures on. */
export interface NoticeTour {
  id: number;
  networks: readonly TrailNetwork[];
  line: readonly LonLat[] | null;
  /** Compared only without a line. */
  waypoints: readonly (LonLat & { name: string })[];
}

/** A closure on a tour. */
export type TourClosure = Closure & ClosedPart;

/** The closures on each tour. */
export function matchClosures(tours: readonly NoticeTour[], trails: readonly ClosedTrail[]): TrailClosures {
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

/** The closed stretches as text, so that a map draws the same ones only once. */
export function closedLines(closures: readonly TourClosure[]): string {
  return JSON.stringify(closures.flatMap(({ stretches }) => stretches.map(({ line }) => line)));
}
