/**
 * Cuts a Camptocamp route record (`GET /routes/<id>?cook=de`) down to what is stored in
 * `source_records`: the route's own facts and its linked waypoints. Everything else is
 * dropped, notably outings, images, books and every author or user field: they are
 * personal data, and outings are CC BY-NC-ND (link only). A list of what to keep, not of
 * what to drop, so a new field in the API is never stored by accident.
 */

import { webMercatorToLonLat, type LonLat } from "../../geo";
import { findLocale } from "../../i18n/locale";
import type { NamedPlaces } from "../../tours/named-places";
import { climbStartM, placeInText } from "./climb-from";
import { comesBack, mentioned } from "./direction";

const ROUTE_FIELDS = [
  "document_id",
  "version",
  "activities",
  "elevation_max",
  "elevation_min",
  "height_diff_up",
  "height_diff_down",
  "orientations",
  "route_types",
  "lift_access",
  "labande_global_rating",
  "snowshoe_rating",
  "hiking_rating",
  "via_ferrata_rating",
  "global_rating",
  "rock_free_rating",
  "ice_rating",
  "mtb_down_rating",
  "calculated_duration",
] as const;

const WAYPOINT_FIELDS = ["document_id", "version", "waypoint_type", "elevation"] as const;

const TITLE_FIELDS = ["lang", "title", "title_prefix"] as const;

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function pick(source: Json, fields: readonly string[]): Json {
  const out: Json = {};
  for (const field of fields) {
    if (field in source) {
      out[field] = source[field];
    }
  }
  return out;
}

function firstLocale(source: Json, fields: readonly string[]): Json[] {
  const [locale] = Array.isArray(source.locales) ? source.locales : [];
  return isObject(locale) ? [pick(locale, fields)] : [];
}

/** An entry's text below this many characters says next to nothing. */
const MIN_TEXT = 100;

/** An entry's own text in the language Camptocamp chose. */
function descriptionOf(source: Json): string {
  const [locale] = Array.isArray(source.locales) ? source.locales : [];
  return isObject(locale) && typeof locale.description === "string" ? locale.description : "";
}

/** Whether an entry has a text of its own; many approaches only link a page of general information. */
const isDescribed = (description: string) => description.replace(/\[\[.*?\]\]/g, "").trim().length >= MIN_TEXT;

/** The waypoints a description mentions, by first mention; links to other routes don't count. */
function mentionedIn(description: string, waypoints: readonly Json[]): number[] {
  const named = waypoints.flatMap(({ document_id: id, locales }) => {
    const [locale] = Array.isArray(locales) ? locales : [];
    return typeof id === "number" && isObject(locale) && typeof locale.title === "string"
      ? [{ id, name: locale.title }]
      : [];
  });
  return mentioned(description.replace(/\[\[routes.*?\]\]/g, " "), named);
}

/** Whether a description ends at the route's only access point; false with several, which say themselves where it ends. */
function returnsToStart(description: string, waypoints: readonly Json[]): boolean {
  const access = waypoints.filter(({ waypoint_type: type }) => type === "access");
  const [locale] = access.length === 1 && Array.isArray(access[0]?.locales) ? access[0].locales : [];
  return isObject(locale) && typeof locale.title === "string" && comesBack(description, locale.title);
}

const numberOf = (value: unknown) => (typeof value === "number" ? value : null);

/** Where a waypoint is and how high; null without either. */
function placeOf({ elevation, geometry }: Json): { at: LonLat; elevationM: number } | null {
  if (typeof elevation !== "number" || !isObject(geometry) || typeof geometry.geom !== "string") {
    return null;
  }
  const { coordinates } = JSON.parse(geometry.geom) as { coordinates: [number, number] };
  return { at: webMercatorToLonLat(coordinates), elevationM: elevation };
}

/** swisstopo's name for where the ascent is counted from, if the entry's text names it. */
function climbStartIn(raw: Json, waypoints: readonly Json[], places: NamedPlaces): string | null {
  const lowestM = climbStartM({
    topM: numberOf(raw.elevation_max),
    lowestM: numberOf(raw.elevation_min),
    ascentM: numberOf(raw.height_diff_up),
  });
  const highest = (isAccess: boolean) =>
    waypoints
      .filter(({ waypoint_type: type }) => (type === "access") === isAccess)
      .flatMap((waypoint) => placeOf(waypoint) ?? [])
      .sort((a, b) => b.elevationM - a.elevationM)[0];
  const [start, top] = [highest(true), highest(false)];
  if (lowestM === null || !start || !top) {
    return null;
  }
  const [locale] = Array.isArray(raw.locales) ? raw.locales : [];
  const texts = isObject(locale) ? [locale.title_prefix, locale.title, locale.description, locale.remarks] : [];
  const text = texts.filter((part) => typeof part === "string").join(" . ");
  return placeInText(text, lowestM, [start.at, top.at], places);
}

/** Which language to take where Camptocamp hasn't chosen one: as it chooses for `cook=de`, German before French. */
const LANGS = ["de", "fr", "en", "it"];

function localesOf(source: Json): Json[] {
  const rank = ({ lang }: Json) => (LANGS.includes(String(lang)) ? LANGS.indexOf(String(lang)) : LANGS.length);
  return (Array.isArray(source.locales) ? source.locales : []).filter(isObject).toSorted((a, b) => rank(a) - rank(b));
}

/**
 * A crag's record (`GET /waypoints/<id>`) cut down to its access points and the language in which it describes the
 * way, if it does; never the text. Null when `raw` isn't an object.
 */
export function trimCrag(raw: unknown): Json | null {
  if (!isObject(raw)) {
    return null;
  }
  const described = localesOf(raw).find(({ access }) => typeof access === "string" && isDescribed(access));
  const { waypoints, waypoint_children: children } = isObject(raw.associations) ? raw.associations : {};
  const linked = [waypoints, children].flatMap((list) => (Array.isArray(list) ? list : [])).filter(isObject);
  const access = linked.filter(({ waypoint_type: type }) => type === "access");
  return {
    ...pick(raw, ["document_id", "version"]),
    access_lang: described?.lang ?? null,
    access_points: [...new Map(access.map((point) => [point.document_id, point])).values()].map((point) => ({
      ...pick(point, ["document_id", "elevation"]),
      geometry: isObject(point.geometry) ? pick(point.geometry, ["geom"]) : null,
      locales: localesOf(point)
        .slice(0, 1)
        .map((locale) => pick(locale, ["lang", "title"])),
    })),
  };
}

/** Whether a record (`cook=de`) has titles in more of the site's languages than the one Camptocamp chose. */
export function hasOtherTitles(raw: unknown): boolean {
  const langs = isObject(raw) && Array.isArray(raw.available_langs) ? raw.available_langs : [];
  return langs.filter((lang) => findLocale(String(lang))).length > 1;
}

/**
 * The trimmed record, or null when `raw` isn't an object (the mapping reports it as invalid). `texts`: the record with
 * its texts in every language, of which only the titles are kept; null without `hasOtherTitles`.
 */
export function trimRoute(raw: unknown, places: NamedPlaces, texts: unknown = null): Json | null {
  if (!isObject(raw)) {
    return null;
  }
  const route = pick(raw, ROUTE_FIELDS);
  if (isObject(raw.geometry)) {
    // The route's point and, where Camptocamp has one, its line (for the map later).
    route.geometry = pick(raw.geometry, ["geom", "geom_detail"]);
  }
  // With `cook`, the first locale is the one Camptocamp chose for the requested language.
  route.locales = firstLocale(raw, TITLE_FIELDS);
  if (isObject(texts)) {
    route.titles = localesOf(texts)
      .filter(({ lang }) => findLocale(String(lang)))
      .map((locale) => pick(locale, TITLE_FIELDS));
  }
  // What the text tells, not the text.
  const description = descriptionOf(raw);
  route.described = isDescribed(description);
  const associations = isObject(raw.associations) ? raw.associations : {};
  const waypoints = (Array.isArray(associations.waypoints) ? associations.waypoints : []).filter(isObject);
  route.mentioned = mentionedIn(description, waypoints);
  route.returns = returnsToStart(description, waypoints);
  route.climb_start = climbStartIn(raw, waypoints, places);
  route.associations = {
    waypoints: waypoints.map((waypoint) => ({
      ...pick(waypoint, WAYPOINT_FIELDS),
      geometry: isObject(waypoint.geometry) ? pick(waypoint.geometry, ["geom"]) : null,
      locales: firstLocale(waypoint, ["lang", "title"]),
    })),
  };
  return route;
}
