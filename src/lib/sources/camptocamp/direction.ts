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

/** The IDs of the waypoints a title names as the start, and as the end: «A >> B», «von A nach B»; null when it doesn't. */
export function titleEnds(title: string, waypoints: readonly Named[]): { from: number[]; to: number[] } | null {
  const parts = title.split(ARROW);
  const [from, to] = parts.length > 1 ? [parts[0], parts.at(-1)] : (FROM_TO.exec(fold(title))?.slice(1) ?? []);
  if (!from || !to) {
    return null;
  }
  const [inFrom, inTo] = [mentioned(from, waypoints), mentioned(to, waypoints)];
  const ends = { from: inFrom.filter((id) => !inTo.includes(id)), to: inTo.filter((id) => !inFrom.includes(id)) };
  return ends.from.length > 0 && ends.to.length > 0 ? ends : null;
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
