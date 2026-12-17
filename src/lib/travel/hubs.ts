/* eslint-disable @typescript-eslint/no-non-null-assertion -- typed arrays indexed within their bounds in hot loops; `?? 0` would only hide bugs. */
/**
 * Hub stations: the origins the nightly run computes travel times from, and the stops a
 * home station's journeys are joined at (docs/ARCHITECTURE.md, "Scaling to many origins").
 * Each Swiss stop belongs to the catchment of the few hubs it reaches fastest; the run
 * stores its legs to and from those hubs, so a journey from any stop is home → hub → trailhead.
 */
import { outboundProfile, returnProfile, type Journey, type Profile, type Window } from "./profile";
import type { TravelStop } from "./stop";
import type { Timetable } from "./timetable";

/** The largest stations, and the gateways to the mountain valleys. */
export const HUBS: readonly TravelStop[] = [
  { id: "8500010", name: "Basel SBB" },
  { id: "8501008", name: "Genève" },
  { id: "8500109", name: "Delémont" },
  { id: "8501120", name: "Lausanne" },
  { id: "8501300", name: "Montreux" },
  { id: "8501400", name: "Aigle" },
  { id: "8501500", name: "Martigny" },
  { id: "8501506", name: "Sion" },
  { id: "8501605", name: "Visp" },
  { id: "8501609", name: "Brig" },
  { id: "8500207", name: "Solothurn" },
  { id: "8502113", name: "Aarau" },
  { id: "8500218", name: "Olten" },
  { id: "8502204", name: "Zug" },
  { id: "8503000", name: "Zürich HB" },
  { id: "8503003", name: "Zürich Stadelhofen" },
  { id: "8503006", name: "Zürich Oerlikon" },
  { id: "8503110", name: "Rapperswil SG" },
  { id: "8503209", name: "Pfäffikon SZ" },
  { id: "8503225", name: "Ziegelbrücke" },
  { id: "8503230", name: "Glarus" },
  { id: "8503424", name: "Schaffhausen" },
  { id: "8504100", name: "Fribourg/Freiburg" },
  { id: "8504200", name: "Yverdon-les-Bains" },
  { id: "8504221", name: "Neuchâtel" },
  { id: "8504300", name: "Biel/Bienne" },
  { id: "8504314", name: "La Chaux-de-Fonds" },
  { id: "8505000", name: "Luzern" },
  { id: "8505004", name: "Arth-Goldau" },
  { id: "8505006", name: "Schwyz" },
  { id: "8505114", name: "Erstfeld" },
  { id: "8505165", name: "Andermatt" },
  { id: "8505213", name: "Bellinzona" },
  { id: "8505300", name: "Lugano" },
  { id: "8505400", name: "Locarno" },
  { id: "8506000", name: "Winterthur" },
  { id: "8506100", name: "Frauenfeld" },
  { id: "8506206", name: "Wil SG" },
  { id: "8506302", name: "St. Gallen" },
  { id: "8507000", name: "Bern" },
  { id: "8507100", name: "Thun" },
  { id: "8507478", name: "Frutigen" },
  { id: "8507483", name: "Spiez" },
  { id: "8507492", name: "Interlaken Ost" },
  { id: "8508005", name: "Burgdorf" },
  { id: "8508207", name: "Langnau i.E." },
  { id: "8508308", name: "Meiringen" },
  { id: "8508391", name: "Stans" },
  { id: "8508399", name: "Engelberg" },
  { id: "8509000", name: "Chur" },
  { id: "8509002", name: "Landquart" },
  { id: "8509068", name: "Klosters Platz" },
  { id: "8509073", name: "Davos Platz" },
  { id: "8509171", name: "Ilanz" },
  { id: "8509179", name: "Disentis/Mustér" },
  { id: "8509251", name: "Samedan" },
  { id: "8509253", name: "St. Moritz" },
  { id: "8509268", name: "Scuol-Tarasp" },
  { id: "8509404", name: "Buchs SG" },
  { id: "8509411", name: "Sargans" },
];

/** How many hubs each stop's legs go to: 3 keep ~98% of journeys within 30 minutes of exact. */
export const HUBS_PER_STOP = 3;

/** Per hub, the journeys from each stop of its catchment to it, and from it back to them. */
export interface HubLegs {
  toHub: Profile;
  fromHub: Profile;
}

/** One of a stop's fastest hubs so far: its position in the hub list, and the journeys to it. */
interface Candidate {
  hub: number;
  minutes: number;
  journeys: Journey[];
}

/**
 * Each hub (its stop at `index`) with its legs to and from the stops of its catchment: the
 * stops whose `count` fastest hubs include it. Fastest means the shortest journey to the hub
 * arriving within `windows.toHub`; ties go to the hub listed first. Hubs themselves and stops
 * that reach no hub belong to no catchment.
 *
 * One scan per hub and direction: the hubs are scanned in turn, and each stop keeps only its
 * `count` fastest so far with their journeys, so memory stays at the size of the legs kept
 * instead of every hub's journeys to every stop.
 */
export function hubLegs<Hub extends { index: number }>(
  tt: Timetable,
  hubs: readonly Hub[],
  stops: readonly number[],
  windows: { toHub: Window; fromHub: Window },
  count: number,
): (Hub & HubLegs)[] {
  const isHub = new Set(hubs.map((hub) => hub.index));
  const fastest = new Map<number, Candidate[]>();
  hubs.forEach(({ index }, hub) => {
    for (const [stop, journeys] of returnProfile(tt, index, windows.toHub, stops)) {
      if (isHub.has(stop)) {
        continue;
      }
      const minutes = Math.min(...journeys.map((journey) => journey.arrival - journey.departure));
      const kept = fastest.get(stop) ?? [];
      // After every hub as fast or faster: a hub listed earlier wins a tie.
      const at = kept.filter((candidate) => candidate.minutes <= minutes).length;
      if (at < count) {
        kept.splice(at, 0, { hub, minutes, journeys });
        kept.length = Math.min(kept.length, count);
        fastest.set(stop, kept);
      }
    }
  });
  const toHub: Profile[] = hubs.map(() => new Map());
  for (const [stop, kept] of [...fastest].sort(([a], [b]) => a - b)) {
    for (const { hub, journeys } of kept) {
      toHub[hub]!.set(stop, journeys);
    }
  }
  return hubs.map((hub, h) => ({
    ...hub,
    toHub: toHub[h]!,
    fromHub: outboundProfile(tt, hub.index, windows.fromHub, [...toHub[h]!.keys()]),
  }));
}
