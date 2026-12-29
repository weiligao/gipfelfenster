import { distanceM, type Vertex } from "../geopackage";
import { ofName, type NamedPlace, type NamedPlaces } from "../../tours/named-places";
import { lonLatToLv95, lv95ToLonLat } from "../../geo";

/**
 * Finds where an SAC tour starts and ends. The data doesn't say, and some lines leave out the first or last
 * stretch, or show only the way down. The route's title does say, as in «Von Gorezmettlen» or «Von Schwarzsee
 * nach Jaun», but often names a village whose lift the tour starts from. So a place the title names counts
 * when it is as far below the top as the stated ascent; otherwise it is the end of the line that fits best.
 */

/** A place that is an end of the tour: its target, an end of its line, or one its title names. */
export type End = { at: Vertex; is: "target" | "line" } | { at: Vertex; is: "named"; place: NamedPlace };

interface Ends {
  /** Null: unknown. */
  start: End | null;
  /** The start itself on a round trip. Null: unknown, such as when the way down goes elsewhere and isn't drawn. */
  end: End | null;
}

/** How far from the line a place the title names may be. */
const NAMED_KM = 5;
/** An end of the line this near to it, and about as high, is that place, whatever the stated ascent. */
const SAME_PLACE_M = 1000;
const SAME_PLACE_UP_M = 120;
/** So is one this near that fits the stated ascent better: the title may name the whole village. */
const SAME_VILLAGE_M = 2000;
/** An end of the line this close to the target is the target. */
const AT_TARGET_M = 200;
/** A tour with less ascent can start next to its target. */
const SHORT_ASCENT_M = 200;
/** A line that ends less than this below the top ends at it: the way down isn't drawn. */
const NEAR_TOP_M = 100;
/** Ends of the line this close are one: the line is a loop. */
export const LOOP_GAP_M = 300;
/** How far the way between an end and the top may be from the stated climb: the larger of both. */
const TOLERANCE_M = 150;
const TOLERANCE = 0.2;

const DESCENT = /^(?:\S*abfahrt|discesa|descente)/iu;
const FROM =
  /(?:(?<!\p{L})(?:von der bergstation|vom bahnhof|von (?:der|den)|vom|von|ab der|ab|aus dem|aus|depuis (?:les|la|le)|depuis|dall[ao]|dal)|^(?:des|de la|du|de|da)) (.+)/iu;
const TO = /(?<!\p{L})(?:nach|jusqu'à|discesa a|descente (?:sur|à|vers)|bis|zur|zum|verso) (.+)/iu;
/** With as much up as down, only this tells a way to elsewhere: «zum Nordwestgipfel» is the target. */
const ELSEWHERE = /(?<!\p{L})(?:nach|jusqu'à) /iu;
/** Where the name after these words is over. */
const NEXT_WORD =
  / (?:über|via|durch|mit|nach|zur|zum|zu|auf|ins?|und|oder|bis|par|vers|avec|per|sopra|con|et|e|ou|aus|vom|von|dans|entlang|abfahrt|descente|discesa|rundtour) /iu;

interface Stated {
  title: string;
  ascentM: number | null;
  descentM: number | null;
  isHut: boolean;
}

export function findEnds(
  { title, ascentM, descentM, isHut }: Stated,
  /** The free ends of its line, whether it comes back to one, and the elevation of the tour's highest place. */
  line: { ends: readonly Vertex[]; isLoop: boolean; topM: number },
  target: Vertex,
  places: NamedPlaces,
): Ends {
  const isTarget = (at: Vertex) => distanceM(at, target) <= AT_TARGET_M;
  const atTarget: End = { at: target, is: "target" };
  const lineEnds = line.ends
    .filter((at, i) => !isTarget(at) && !line.ends.slice(0, i).some((other) => distanceM(at, other) <= LOOP_GAP_M))
    .map((at): End => ({ at, is: "line" }));

  /** The places the title names after `word`, near the line. */
  const namedBy = (word: RegExp): End[] => {
    const name = word.exec(title)?.[1]?.split(NEXT_WORD)[0];
    const around = [...line.ends, target].map(([east, north]) => lv95ToLonLat([east, north]));
    return (name ? ofName(name, around, NAMED_KM, places) : []).map((place) => {
      const [east, north] = lonLatToLv95(place.position);
      return { at: [east, north, place.elevationM], is: "named", place };
    });
  };
  const toleranceOf = (climbM: number) => Math.max(TOLERANCE_M, TOLERANCE * climbM);
  /** How much more is stated than a place is below the top: what goes up and down on the way. */
  const spareOf = (climbM: number, { at }: End) => climbM - (line.topM - at[2]);
  /** Whether a place isn't too far below the top for the stated climb. */
  const isPossible = (climbM: number | null, end: End) =>
    climbM === null || spareOf(climbM, end) >= -toleranceOf(climbM);
  /** The end the title names, if the line ends there, or if it is as far below the top as stated. */
  const byName = (named: readonly End[], climbM: number | null, all: readonly End[]): End | null => {
    // «Von Bivio (Skigebiet)» is from the top of the lift, though the line also goes down to the village.
    const possible = all.filter((end) => isPossible(climbM, end));
    const ends = possible.length > 0 ? possible : all;
    const near = named.flatMap((place) => ends.map((end) => ({ place, end, awayM: distanceM(place.at, end.at) })));
    const there = near.filter(
      ({ place, end, awayM }) => awayM <= SAME_PLACE_M && Math.abs(place.at[2] - end.at[2]) <= SAME_PLACE_UP_M,
    );
    if (there.length > 0 || climbM === null) {
      return least(there, ({ awayM }) => awayM)?.end ?? null;
    }
    const fitting = named.filter(
      (place) =>
        Math.abs(spareOf(climbM, place)) <= toleranceOf(climbM) && (climbM <= SHORT_ASCENT_M || !isTarget(place.at)),
    );
    const village = near.filter(({ place, awayM }) => fitting.includes(place) && awayM <= SAME_VILLAGE_M);
    return least([...village.map(({ end }) => end), ...fitting], (end) => Math.abs(spareOf(climbM, end)));
  };

  /** Where the tour ends that starts there. */
  const endFrom = (start: End | null): End | null => {
    // Where the line begins after its start, its nearest end isn't the tour's; where it shows only the way down, it is.
    const first =
      start?.is === "named"
        ? least(
            lineEnds.filter((end) => isPossible(ascentM, end)),
            ({ at }) => distanceM(at, start.at),
          )
        : start;
    const others = lineEnds.filter((end) => end !== first);
    const named = byName(namedBy(TO), descentM, others);
    // A tour can end at a hut, but not on a summit.
    if (named || (isHut && start !== atTarget)) {
      return named ?? atTarget;
    }
    if (descentM === null) {
      return others[0] ?? null;
    }
    const end = least(others, (other) => Math.abs(spareOf(descentM, other)));
    const isDown = end !== null && line.topM - end.at[2] >= Math.min(NEAR_TOP_M, descentM);
    return isDown && isPossible(descentM, end) ? end : null;
  };

  const isToHut = isHut && FROM.test(title);
  if (!isToHut && (ascentM === null || DESCENT.test(title))) {
    return { start: atTarget, end: endFrom(atTarget) };
  }
  const isBack = descentM === null || descentM === ascentM;
  /** How far an end is from fitting; on a tour one way also by how much higher or lower the line's other end is. */
  const misfit = (start: End) => {
    const others = isBack ? [] : lineEnds.filter((end) => end !== start);
    const rises = others.map((end) => Math.abs(end.at[2] - start.at[2] - ((ascentM ?? 0) - (descentM ?? 0))));
    return Math.abs(spareOf(ascentM ?? 0, start)) + (rises.length > 0 ? Math.min(...rises) : 0);
  };
  const best = least(lineEnds, misfit);
  const fits = best !== null && isPossible(ascentM, best);
  const from = namedBy(FROM);
  // Such as from a lift to the summit, on to elsewhere.
  const isFromTarget =
    !isBack &&
    !isHut &&
    descentM > (ascentM ?? 0) &&
    (!FROM.test(title) || (ascentM ?? 0) <= SHORT_ASCENT_M || from.some(({ at }) => isTarget(at)));
  const unnamed = isFromTarget ? atTarget : null;
  // The line goes from the target to its only other end, as far down as stated: the Matterhorn Glacier Trail.
  const isDownFromTarget =
    isFromTarget &&
    best !== null &&
    lineEnds.length === 1 &&
    line.ends.some(isTarget) &&
    Math.abs(target[2] - best.at[2] - (descentM - (ascentM ?? 0))) <= toleranceOf(descentM - (ascentM ?? 0));
  const start = byName(from, ascentM, lineEnds) ?? (fits && !isDownFromTarget ? best : unnamed);
  const isThere = isBack ? lineEnds.length < 2 || !ELSEWHERE.test(title) : lineEnds.length < 2 && !isHut && line.isLoop;
  return { start, end: isThere ? start : endFrom(start) };
}

function least<Item>(items: readonly Item[], by: (item: Item) => number): Item | null {
  return items.toSorted((a, b) => by(a) - by(b))[0] ?? null;
}
