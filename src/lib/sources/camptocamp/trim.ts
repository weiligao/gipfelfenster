/**
 * Cuts a Camptocamp route record (`GET /routes/<id>?cook=de`) down to what is stored in
 * `source_records`: the route's own facts and its linked waypoints. Everything else is
 * dropped, notably outings, images, books and every author or user field: they are
 * personal data, and outings are CC BY-NC-ND (link only). A list of what to keep, not of
 * what to drop, so a new field in the API is never stored by accident.
 */

const ROUTE_FIELDS = [
  "document_id",
  "version",
  "activities",
  "durations",
  "elevation_max",
  "elevation_min",
  "height_diff_up",
  "height_diff_down",
  "route_length",
  "orientations",
  "route_types",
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

/** Whether an entry has a text of its own; many approaches only link a page of general information. */
function isDescribed(source: Json): boolean {
  const [locale] = Array.isArray(source.locales) ? source.locales : [];
  const text = isObject(locale) && typeof locale.description === "string" ? locale.description : "";
  return text.replace(/\[\[.*?\]\]/g, "").trim().length >= MIN_TEXT;
}

/** The trimmed record, or null when `raw` isn't an object (the mapping reports it as invalid). */
export function trimRoute(raw: unknown): Json | null {
  if (!isObject(raw)) {
    return null;
  }
  const route = pick(raw, ROUTE_FIELDS);
  if (isObject(raw.geometry)) {
    // The route's point and, where Camptocamp has one, its line (for the map later).
    route.geometry = pick(raw.geometry, ["geom", "geom_detail"]);
  }
  // With `cook`, the first locale is the one Camptocamp chose for the requested language.
  route.locales = firstLocale(raw, ["lang", "title", "title_prefix"]);
  // Whether there is a text, not the text.
  route.described = isDescribed(raw);
  const associations = isObject(raw.associations) ? raw.associations : {};
  const waypoints = Array.isArray(associations.waypoints) ? associations.waypoints : [];
  route.associations = {
    waypoints: waypoints.filter(isObject).map((waypoint) => ({
      ...pick(waypoint, WAYPOINT_FIELDS),
      geometry: isObject(waypoint.geometry) ? pick(waypoint.geometry, ["geom"]) : null,
      locales: firstLocale(waypoint, ["lang", "title"]),
    })),
  };
  return route;
}
