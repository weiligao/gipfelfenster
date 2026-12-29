import type { LonLat } from "../../geo";
import { BETWEEN_PARTS } from "../../tours/place-names";

/**
 * Which way a traverse goes, from what Camptocamp's authors write: it lists the waypoints in no order, and its lines
 * are drawn from either end. The title often says it («Ferden >> Loèche-les-Bains»), else the order in which the
 * description first mentions the waypoints.
 */

interface Named {
  id: number;
  name: string;
}

/** Lower case, without accents and punctuation, so that the spellings of a name match. */
export const fold = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Words that many names share, which alone don't tell a place. */
export const COMMON = new Set(
  (
    "aiguille alpage arete auberge bahnhof berghaus berghotel bergstation biwak bivacco bivouac cabane cabanne capanna " +
    "chalet chamanna chamonna camona dorfplatz glacier gletscher grand grande grosse grosser grosses hinter hinteres " +
    "hutte kleine kleiner kleines klein lucke mittel monte ober obere oberes parking parkplatz passo petit petite " +
    "piccolo pointe punta refuge rifugio saint sankt spitze station talstation telepherique telesiege unter vorder " +
    "vorderes"
  ).split(" "),
);

/** Where a folded text first mentions a place: by its name or a part of it, else by one of its distinctive words; or null. */
function mentionedAt(name: string, text: string): number | null {
  const first = (words: readonly string[], end: string) => {
    const found = words.flatMap((word) => {
      const at = ` ${text} `.indexOf(` ${word}${end}`);
      return at < 0 ? [] : [at];
    });
    return found.length > 0 ? Math.min(...found) : null;
  };
  const names = [name, ...name.split(BETWEEN_PARTS)].map(fold);
  const words = names.flatMap((part) => part.split(" "));
  return (
    first(
      names.filter((part) => part.length > 3 && !COMMON.has(part)),
      " ",
    ) ??
    first(
      words.filter((word) => word.length > 4 && !COMMON.has(word)),
      "",
    )
  );
}

/** The IDs of the waypoints a description mentions, in the order of their first mention. */
export function mentioned(description: string, waypoints: readonly Named[]): number[] {
  const text = fold(description);
  return waypoints
    .flatMap(({ id, name }) => {
      const at = mentionedAt(name, text);
      return at === null ? [] : [{ id, at }];
    })
    .sort((a, b) => a.at - b.at)
    .map(({ id }) => id);
}

/** How much of a description's end says where the tour ends, in folded characters. */
const ENDING_LENGTH = 300;

/** "Back to the start" and "down the way up" in the languages of the descriptions, folded. */
const BACK_AT_START = new RegExp(
  [
    "point de depart|parking de depart|punto di partenza|ausgangspunkt",
    "(?:rejoin\\w*|retrouv\\w*|retour) .{0,40}(?:itineraire|voie|trace|route) (?:de )?(?:la )?montee",
    "ricongiung\\w* .{0,60}salita|raggiung\\w* la via di salita",
    "discesa (?:come (?:la )?(?:via|per)|per la via di salita)|come la salita|stesso itinerario",
    "par (?:le|la) meme (?:itineraire|chemin|voie)|gleiche\\w* (?:route|weg)",
  ].join("|"),
);

/**
 * Whether the end of a description says that the tour comes back to its start: it names it, or says so in words. Its
 * start's name counts without the place it is near («Niederried bei Interlaken»), which can be on the way home.
 */
export function comesBack(description: string, start: string): boolean {
  const ending = fold(description.replace(/\[\[[^\]|]*\|?|\[img.*?\]/g, " ")).slice(-ENDING_LENGTH);
  const [name = start] = start.split(/ (?:bei|b\.) /);
  return mentionedAt(name, ending) !== null || BACK_AT_START.test(ending);
}

const ARROW = /\s*(?:>+|→|➜|⇒|[-–=]>|»)\s*/;
const FROM_TO = /\b(?:von|de|du|des|depuis|da|dal|dalla|from) (.+?) (?:nach|zum|zur|bis|a|au|aux|al|alla|to) (.+)/;
/** After the arrow, what names the start after all: «N >> S - depuis San Bernardino», «E → W, de Münster à Fafleralp». */
const STARTS_AT = /(?:\sdepuis|[,–-]\s*(?:de|du|depuis|da|dal|dalla|von|from))\s.*/i;
/** What a title says of the way, not of its ends: «par l'hospice». */
const VIA = /\s(?:par|via|über|per)\s.*/i;

/** A dash between places, not one within a name: «Soleure - Bienne», but not «Saint-Gingolph». */
const DASH = /\s[-–—]\s*|[-–—]\s/;

/** The start and the end that «de A à B» names, in the first part of a title that has it. */
function fromTo(title: string): [from: string, to: string] | null {
  for (const part of [...title.split(","), title]) {
    const [, from, to] = FROM_TO.exec(fold(part)) ?? [];
    if (from && to) {
      return [from, to];
    }
  }
  return null;
}

/** A compass direction at the end of a title's part, or at its start before more: «Sens W», «E - Col du Pillon». */
const BEARING = /(?:^|\s)([NSEWO]{1,2})(?=\s*$|\s+[-–(]|\s+de\s)/;

/** The parts of a title that name the start and the end: around its arrows, or with words. Empty where it has none. */
function partsOf(title: string, waypoints: readonly Named[]): [from: string, to: string] {
  const parts = title.split(ARROW);
  if (parts.length === 1) {
    return fromTo(title) ?? ["", ""];
  }
  const last = parts.at(-1) ?? "";
  const end = last.replace(STARTS_AT, "");
  if (mentioned(end, waypoints).length === 0 || BEARING.test(end)) {
    // «N >> S - depuis San Bernardino», «E > W de Stansstad à Entlebuch»: the arrow is between directions.
    const named = fromTo(last) ?? (end === last ? null : ([last.slice(end.length), ""] as [string, string]));
    if (named) {
      return named;
    }
  }
  const [from = ""] = parts.filter((part) => mentioned(part, waypoints).length > 0 || !BEARING.test(part));
  return [from === last ? "" : from, end];
}

/** The first and the last of the places a title has dashes between: «Bivio - Casaccia - Juf, balcon nord». */
function aroundDashes(title: string): [from: string, to: string] {
  const start = STARTS_AT.exec(title)?.[0];
  if (start) {
    // «Arête S depuis la Vermigelhütte, descente sur Hospental»
    return [start.replace(/^,/, "").split(",")[0] ?? "", ""];
  }
  const parts = title.split(DASH);
  return parts.length > 1 ? [parts[0] ?? "", parts.at(-1)?.split(",")[0] ?? ""] : ["", ""];
}

export interface TitleEnds {
  from: number[];
  to: number[];
}

function endsIn([from, to]: [from: string, to: string], waypoints: readonly Named[]): TitleEnds | null {
  const [inFrom, inTo] = [mentioned(from.replace(VIA, ""), waypoints), mentioned(to.replace(VIA, ""), waypoints)];
  const ends = { from: inFrom.filter((id) => !inTo.includes(id)), to: inTo.filter((id) => !inFrom.includes(id)) };
  return ends.from.length > 0 || ends.to.length > 0 ? ends : null;
}

/**
 * The IDs of the waypoints a title names as the start, and as the end: «A >> B», «von A nach B». One is empty
 * where that place isn't a waypoint; null when both are.
 */
export const titleEnds = (title: string, waypoints: readonly Named[]) => endsIn(partsOf(title, waypoints), waypoints);

/** The same for a title with dashes. They can also stand between places in no order, so an arrow or words come first. */
export const dashEnds = (title: string, waypoints: readonly Named[]) => endsIn(aroundDashes(title), waypoints);

/** A direction, east and north positive. */
interface Bearing {
  east: number;
  north: number;
}

/** Which way a title says a tour goes by the compass: «Sens E → W» is west; null without. */
export function titleBearing(title: string): Bearing | null {
  const [from, to] = title.split(ARROW).map((part) => BEARING.exec(part)?.[1]);
  if (!from || !to) {
    return null;
  }
  const along = (bearing: string, plus: RegExp, minus: RegExp) =>
    Number(plus.test(bearing)) - Number(minus.test(bearing));
  const east = along(to, /E/, /[WO]/) - along(from, /E/, /[WO]/);
  const north = along(to, /N/, /S/) - along(from, /N/, /S/);
  return east === 0 && north === 0 ? null : { east, north };
}

/**
 * Whether a tour's ends lie against a compass direction; and whether that is `clear`, as they lie more along it than
 * across: «E → W» can be the way over the summit, and says little of a hut south of the valley station. Null when it
 * doesn't tell.
 */
export function againstBearing(
  bearing: Bearing,
  first: LonLat,
  last: LonLat,
): { against: boolean; clear: boolean } | null {
  const east = (last.lon - first.lon) * Math.cos((first.lat * Math.PI) / 180);
  const north = last.lat - first.lat;
  const along = bearing.east * east + bearing.north * north;
  const across = bearing.east * north - bearing.north * east;
  return along === 0 ? null : { against: along < 0, clear: Math.abs(along) > Math.abs(across) };
}

/**
 * The IDs of the waypoints a title strings together with arrows, in that order: «Wildstrubel >> Grossstrubel >> Lenk»;
 * and whether the first and the last of them are what it starts and ends with, not a place that isn't a waypoint.
 */
export function titleChain(
  title: string,
  waypoints: readonly Named[],
): { chain: number[]; startsAtFirst: boolean; endsAtLast: boolean } {
  const parts = title.replace(STARTS_AT, "").split(ARROW);
  const named = parts.map((part) => {
    const ids = mentioned(part.replace(VIA, ""), waypoints);
    return ids.length === 1 ? ids : [];
  });
  return {
    chain: parts.length > 1 ? [...new Set(named.flat())] : [],
    startsAtFirst: named[0]?.length === 1,
    endsAtLast: named.at(-1)?.length === 1,
  };
}

/**
 * Whether a text goes against the order of a tour's places: `steps` are how many places along that order it goes from
 * one to another. Null when there are none, or some go one way and some the other.
 */
export function isReversed(steps: readonly number[]): boolean | null {
  const forward = steps.some((step) => step > 0);
  const back = steps.some((step) => step < 0);
  return forward === back ? null : back;
}
