/**
 * Travel from a home stop that isn't a hub: its legs to and from its hubs (stored for the
 * stops of each hub's catchment, `hubs.ts`) joined with the hubs' journeys to and from the
 * trailheads. A joined journey changes at the hub, so it can take longer than the fastest
 * real one (a detour through the hub, or a change where one could stay on board), never
 * shorter: every joined journey can be taken. It may walk into the hub and out again (from a
 * bus stop through the station to a cable car), both walks from the timetable, which the
 * nightly scan, with at most one walk between two vehicles, doesn't offer. With a bike, it has
 * the notes of both.
 */
import type { Journey } from "./profile";
import type { TravelRow } from "./rows";
import type { TravelDay } from "./tour-day";
import { BACK_WINDOW, OUT_WINDOW } from "./windows";

/** A hub of a home stop: its stop number and the minutes needed to change vehicles there. */
interface Hub {
  id: string;
  change: number;
}

/** Per stop number, the hubs its legs are stored under that day (at most `HUBS_PER_STOP`). */
export type Catchments = Map<string, Hub[]>;

/** One hub's day as the join needs it: its name, its journeys to and from the trailheads, and a home stop's legs. */
export interface HubDay extends Hub {
  name: string;
  out: TravelRow;
  back: TravelRow;
  /** The home stop's legs to the hub, and from the hub back home. */
  toHub: Journey[];
  fromHub: Journey[];
}

/**
 * Each journey of `first`, a change of `change` minutes, then the earliest journey of
 * `second` leaving after it. Both lists are a stored profile's: sorted by departure, and
 * no journey arrives later than one leaving after it, so the earliest departure that can
 * be reached also arrives first.
 */
export function chain(first: readonly Journey[], second: readonly Journey[], change: number): Journey[] {
  const joined: Journey[] = [];
  let next = 0;
  for (const leg of first) {
    while (next < second.length && (second[next]?.departure ?? 0) < leg.arrival + change) {
      next++;
    }
    const onward = second[next];
    if (onward === undefined) {
      break;
    }
    const notes = (leg.notes ?? 0) | (onward.notes ?? 0);
    joined.push({ departure: leg.departure, arrival: onward.arrival, ...(notes !== 0 && { notes }) });
  }
  return joined;
}

/**
 * The useful journeys, sorted by departure: those no other journey beats by leaving later
 * and arriving no later, as in a stored profile (`profile.ts`).
 */
export function useful(journeys: readonly Journey[]): Journey[] {
  const latestFirst = [...journeys].sort((a, b) => b.departure - a.departure || a.arrival - b.arrival);
  const kept: Journey[] = [];
  let arrival = Infinity;
  for (const journey of latestFirst) {
    if (journey.arrival < arrival) {
      kept.push(journey);
      arrival = journey.arrival;
    }
  }
  return kept.reverse();
}

/**
 * The day from `home` through its hubs, as if `home` were an origin of the nightly run:
 * journeys leaving home in `OUT_WINDOW` and getting home in `BACK_WINDOW`. A trailhead
 * that is one of the hubs is reached by the leg alone.
 */
export function joinedDay(home: string, date: string, hubs: readonly HubDay[]): TravelDay {
  const out = new Map<string, Journey[]>();
  const back = new Map<string, Journey[]>();
  const add = (row: Map<string, Journey[]>, stop: string, journeys: Journey[]) => {
    if (stop !== home && journeys.length > 0) {
      row.set(stop, [...(row.get(stop) ?? []), ...journeys]);
    }
  };
  for (const hub of hubs) {
    const via = (journeys: Journey[]) =>
      journeys.map((journey) => ({ ...journey, via: { id: hub.id, name: hub.name } }));
    for (const [stop, journeys] of hub.out) {
      add(out, stop, via(chain(hub.toHub, journeys, hub.change)));
    }
    for (const [stop, journeys] of hub.back) {
      add(back, stop, via(chain(journeys, hub.fromHub, hub.change)));
    }
    add(out, hub.id, hub.toHub);
    add(back, hub.id, hub.fromHub);
  }
  const keep = (row: Map<string, Journey[]>, inWindow: (journey: Journey) => boolean): TravelRow => {
    const kept = new Map<string, Journey[]>();
    for (const [stop, journeys] of row) {
      const best = useful(journeys.filter(inWindow));
      if (best.length > 0) {
        kept.set(stop, best);
      }
    }
    return kept;
  };
  return {
    date,
    out: keep(out, (journey) => journey.departure >= OUT_WINDOW.from && journey.departure <= OUT_WINDOW.to),
    back: keep(back, (journey) => journey.arrival >= BACK_WINDOW.from && journey.arrival <= BACK_WINDOW.to),
  };
}
