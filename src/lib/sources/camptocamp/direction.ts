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
const fold = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Words that many names share, which alone don't tell a place. */
const COMMON = new Set(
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
  const names = [name, ...name.split(/[/,()]| [–-] /)].map(fold);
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

const ARROW = /\s*(?:>+|→|➜|⇒|[-–=]>|»)\s*/;
const FROM_TO = /\b(?:von|de|du|des|depuis|da|dal|dalla|from) (.+?) (?:nach|zum|zur|bis|a|au|aux|al|alla|to) (.+)/;
/** After the arrow, what names the start after all: «N >> S - depuis San Bernardino», «E → W, de Münster à Fafleralp». */
const STARTS_AT = /(?:\sdepuis|[,–-]\s*(?:de|du|depuis|da|dal|dalla|von|from))\s.*/i;
/** What a title says of the way, not of its ends: «par l'hospice». */
const VIA = /\s(?:par|via|über|per)\s.*/i;

/** The parts of a title that name the start and the end; empty where it has none. */
function partsOf(title: string): [from: string, to: string] {
  const parts = title.split(ARROW);
  const start = parts.length > 1 ? STARTS_AT.exec(parts.at(-1) ?? "")?.[0] : title;
  if (start === undefined) {
    return [parts[0] ?? "", parts.at(-1) ?? ""];
  }
  const [, from, to] = FROM_TO.exec(fold(start)) ?? [];
  return from && to ? [from, to] : [parts.length > 1 ? start : "", ""];
}

/**
 * The IDs of the waypoints a title names as the start, and as the end: «A >> B», «von A nach B». One is empty
 * where that place isn't a waypoint; null when both are.
 */
export function titleEnds(title: string, waypoints: readonly Named[]): { from: number[]; to: number[] } | null {
  const [from, to] = partsOf(title);
  const [inFrom, inTo] = [mentioned(from.replace(VIA, ""), waypoints), mentioned(to.replace(VIA, ""), waypoints)];
  const ends = { from: inFrom.filter((id) => !inTo.includes(id)), to: inTo.filter((id) => !inFrom.includes(id)) };
  return ends.from.length > 0 || ends.to.length > 0 ? ends : null;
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
