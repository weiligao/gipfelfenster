/**
 * Finding a stop by what someone types into the station field: every word typed must start a
 * word of the stop's name, ignoring case and accents ("zur hb" finds "Zürich HB", "geneve"
 * finds "Genève").
 */
import type { TravelStop } from "./stop";

/** Shortest query that gets suggestions: one letter matches thousands of stops. */
export const MIN_QUERY = 2;

/** Suggestions per query. */
const LIMIT = 8;

interface Indexed {
  stop: TravelStop;
  /** The name's words, folded, joined by single spaces. */
  key: string;
  words: string[];
}

export type StopIndex = Indexed[];

/** Lowercase, without accents. */
function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

const wordsOf = (text: string) =>
  fold(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** Folds every name once, so each query only compares strings. */
export function stopIndex(stops: Iterable<TravelStop>): StopIndex {
  return [...stops].map((stop) => {
    const words = wordsOf(stop.name);
    return { stop, key: words.join(" "), words };
  });
}

/**
 * The stops matching `query`, best first: a name that is the query, then names starting with
 * it, then the rest; shorter names before longer ones ("Bern" before "Bern Wankdorf").
 */
export function findStops(index: StopIndex, query: string): TravelStop[] {
  const typed = wordsOf(query);
  if (typed.join("").length < MIN_QUERY) {
    return [];
  }
  const whole = typed.join(" ");
  const rank = (entry: Indexed) => {
    if (entry.key === whole) {
      return 0;
    }
    return entry.key.startsWith(whole) ? 1 : 2;
  };
  return index
    .filter((entry) => typed.every((word) => entry.words.some((own) => own.startsWith(word))))
    .map((entry) => ({ entry, rank: rank(entry) }))
    .sort(
      (a, b) => a.rank - b.rank || a.entry.key.length - b.entry.key.length || a.entry.key.localeCompare(b.entry.key),
    )
    .slice(0, LIMIT)
    .map(({ entry }) => entry.stop);
}
