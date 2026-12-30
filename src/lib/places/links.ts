import { distanceKm, type LonLat } from "../geo";
import { lettersApart, SPELLING } from "../tours/place-names";

/**
 * The websites of huts, inns and lifts: which entry of a source is one of our huts, and which link a place gets.
 * Independent of the sources; `src/lib/sources/<source>/` reads their entries.
 */

/** Where a link comes from, the first choice first: a hut's own website, then its page at the SAC. */
export const HUT_LINK_SOURCES = ["openstreetmap", "camptocamp", "sac"] as const;
/**
 * A lift's own website or that of the company that runs it. The timetable is matched by stop number, OpenStreetMap by
 * distance, which can find the lift next to it; the list by hand is the last resort.
 */
export const LIFT_LINK_SOURCES = ["timetable", "openstreetmap", "by-hand"] as const;
/** The centers, clubs and regions of cross-country trails: a list by hand (`ski-centers.ts`). */
export const CENTER_LINK_SOURCES = ["centers"] as const;
export type LinkSource =
  (typeof HUT_LINK_SOURCES)[number] | (typeof LIFT_LINK_SOURCES)[number] | (typeof CENTER_LINK_SOURCES)[number];

export interface PlaceLink {
  url: string;
  source: LinkSource;
  /** Set when the page was gone at the last check: at the next one it loses its place. */
  gone?: true;
}

/**
 * Each place's link by node ID, by `stopKey` those of the lift stops without timetable data, and by `trailKey` those of
 * cross-country trails.
 */
export type PlaceLinks = Record<string, PlaceLink>;

/** A stop's key in `PlaceLinks`: a hut or summit can have a lift's stop near it, whose website isn't the place's. */
export const stopKey = (stopId: string): string => `stop-${stopId}`;

/** The key in `PlaceLinks` of a cross-country trail, by its number on SchweizMobil: an import may change node IDs. */
export const trailKey = (number: string): string => `trail-${number}`;

/** The same from the trail's page; null for another tour's page. */
export function trailKeyOf(url: string): string | null {
  const number = /^https:\/\/schweizmobil\.ch\/de\/langlaufen\/route-(\d+)$/.exec(url)?.[1];
  return number === undefined ? null : trailKey(number);
}

/** A hut or inn as a source has it. */
export interface NamedPosition {
  name: string;
  position: LonLat;
}

/** The same with its website, or its page at the SAC. */
export interface WebsiteEntry extends NamedPosition {
  url: string;
}

/** A source's own position for a hut is this near ours. */
const SAME_HUT_KM = 0.2;
/** A shorter name is part of too many others. */
const MIN_PART = 4;

/** Words that say what a place is, not which one: «Capanna Cadagno CAS» is «Rifugio Cadagno». */
const GENERIC =
  /\b(sac|cas|cai|hut|cabane|capanna|chamanna|chamonna|camona|refuge|rifugio|rif|bivouac|bivacco|biwak|gite|auberge|albergo|ristorante|buvette|berghaus|berggasthaus|berggasthof|berghotel|bergrestaurant|bergbeizli|gasthaus|gasthof|restaurant|hotel|de|la|le|les|du|des|da|del|della|di|l|d|der|die|das|zum|zur)\b/g;

/** What is left of a name without them: «Länta-Hütte SAC» is "lanta". */
function coreOf(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/hue?tten?\b/g, " ")
    .replace(/[^a-z]+/g, " ")
    .replace(GENERIC, " ")
    .replaceAll(" ", "");
}

function sameHut(a: string, b: string): boolean {
  const [one, other] = [coreOf(a), coreOf(b)];
  if (one === "" || other === "") {
    return false;
  }
  const [short, long] = one.length < other.length ? [one, other] : [other, one];
  return (
    one === other ||
    (short.length >= MIN_PART && long.includes(short)) ||
    lettersApart(one, other) <= SPELLING * long.length
  );
}

/** Roughly the latitude of `SAME_HUT_KM`, to skip most entries without computing a distance. */
const SAME_HUT_DEGREES = 0.002;

/**
 * The entry that is this hut: the nearest within 200 m with its name, however spelled. Never by distance alone: an
 * inn's neighbor is another inn.
 */
export function entryOf<Entry extends NamedPosition>(hut: NamedPosition, entries: readonly Entry[]): Entry | null {
  const [nearest] = entries
    .filter(
      ({ position }) =>
        Math.abs(position.lat - hut.position.lat) <= SAME_HUT_DEGREES &&
        distanceKm(position, hut.position) <= SAME_HUT_KM,
    )
    .filter(({ name }) => sameHut(name, hut.name))
    .sort((a, b) => distanceKm(a.position, hut.position) - distanceKm(b.position, hut.position));
  return nearest ?? null;
}

/**
 * A website as a source's contributors wrote it, as an address the page can link to: the first of several, with a
 * protocol. Null for anything that isn't a web page: anyone can edit these, and a `javascript:` address would run on
 * our page.
 */
export function websiteUrl(text: string | null | undefined): string | null {
  const first = text?.split(";")[0]?.trim() ?? "";
  const address = /^[a-z][a-z\d+.-]*:(?!\d)/i.test(first) ? first : `https://${first}`;
  const url = URL.parse(address);
  if (!url || !/^https?:$/.test(url.protocol) || !url.hostname.includes(".") || url.username || url.password) {
    return null;
  }
  return url.href;
}

/** What a check of a link found (`src/server/places/check.ts`). */
export type LinkState = "works" | "gone" | "moved" | "unclear";

/**
 * Whether a link is shown after a check; one that was fine until now gets a second one, a week later. One that leads to
 * another site is shown only with `showMoved`.
 */
export function keptLink(
  link: PlaceLink,
  state: LinkState,
  before: PlaceLink | undefined,
  { showMoved = false } = {},
): PlaceLink | null {
  if (state === "works" || state === "unclear" || (state === "moved" && showMoved)) {
    return { url: link.url, source: link.source };
  }
  // Sources often write http for a page that the check found on https.
  const shown =
    before && !before.gone && before.url.replace(/^http:/, "https:") === link.url.replace(/^http:/, "https:");
  return shown && state === "gone" ? { ...before, source: link.source, gone: true } : null;
}
