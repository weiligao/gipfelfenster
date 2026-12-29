import { z } from "zod";
import type { SourceLanguage, WildlifeZone } from "../../notices/wildlife";
import { USED_CANTONS } from "./cantons";

/**
 * The cantons' wildlife rest zones and the federal game reserves, as geo.admin.ch's API returns FOEN's layers. Both also
 * have the ways through them, as lines, which are skipped: cleared roads and winter trails aren't among them.
 */

const words = z.string().transform((text) => text.trim().replace(/\s+/g, " "));

const featureSchema = z.object({
  featureId: z.number(),
  geometry: z.object({
    type: z.literal("MultiPolygon"),
    coordinates: z.array(z.array(z.array(z.tuple([z.number(), z.number()]).rest(z.number())))),
  }),
  properties: z.object({
    schutzs_de: z.enum(["rechtsverbindlich", "empfohlen"]),
    best_de: words,
    best_fr: words,
    best_it: words,
    schutzzeit: words,
    zusatzinformation: words,
    kanton: z.string(),
    url_kanton: z.url().nullable(),
  }),
});
const NAME = {
  "rest-zone": z.object({ properties: z.object({ wrz_name: words }) }).transform((zone) => zone.properties.wrz_name),
  reserve: z.object({ properties: z.object({ jb_name: words }) }).transform((zone) => zone.properties.jb_name),
};
const lineSchema = z.object({ geometry: z.object({ type: z.literal("LineString") }) });

// Also as "16.12 - 31.03." and "10.01.- 31.07..".
const RANGE = /^(\d{1,2})\.(\d{1,2})\.? ?[-–] ?(\d{1,2})\.(\d{1,2})\.{0,2}$/;

/** The first and last day of "20.12. - 30.04."; null for anything else, such as "16.12. bis Ende Skisaison". */
export function parseSeason(season: string): WildlifeZone["period"] {
  const [, day, month, toDay, toMonth] = RANGE.exec(season)?.map((part) => part.padStart(2, "0")) ?? [];
  return day && month && toDay && toMonth ? { from: `${month}-${day}`, to: `${toMonth}-${toDay}` } : null;
}

/** The reserves' additions are in the language of the page they link. */
const RESERVE_PAGES: Record<string, SourceLanguage> = {
  "https://www.bafu.admin.ch/districts-francs": "fr",
  "https://www.bafu.admin.ch/bandite-caccia": "it",
};

/** The zones of one layer. Throws when one isn't as expected: the data's format has changed. */
export function parseZones(
  features: readonly unknown[],
  kind: WildlifeZone["kind"],
): { zones: Record<string, WildlifeZone>; leftOut: number } {
  const areas = features.filter((feature) => !lineSchema.safeParse(feature).success);
  if (areas.length === 0) {
    // There are always some: the API answers an unknown or emptied layer without an error.
    throw new Error(`No areas among the features of the ${kind} layer`);
  }
  const zones = areas.flatMap((area) => {
    const { featureId, geometry, properties } = featureSchema.parse(area);
    const {
      kanton,
      best_de: de,
      best_fr: fr,
      best_it: it,
      schutzzeit: season,
      zusatzinformation,
      url_kanton: url,
    } = properties;
    if (kind === "rest-zone" && !USED_CANTONS.includes(kanton)) {
      return [];
    }
    const reserveLang = RESERVE_PAGES[url ?? ""] ?? "de";
    const zone: WildlifeZone = {
      kind,
      name: NAME[kind].parse(area),
      rule: { de, fr, it },
      isBinding: properties.schutzs_de === "rechtsverbindlich",
      season,
      period: parseSeason(season),
      // Some only repeat the rule.
      extra: zusatzinformation === "" || zusatzinformation === de ? null : zusatzinformation,
      lang: kind === "rest-zone" && kanton === "TI" ? "it" : reserveLang,
      url,
      outline: geometry.coordinates.map((rings) =>
        rings.map((ring) => ring.map(([lon, lat]): [number, number] => [lon, lat])),
      ),
    };
    return [[`${kind}:${featureId}`, zone] as const];
  });
  return { zones: Object.fromEntries(zones), leftOut: areas.length - zones.length };
}
