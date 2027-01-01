import { z } from "zod";
import { lonLatToLv95, type LonLat } from "../../geo";
import type { Locale } from "../../i18n";
import type { ClosedTrail, ClosureTexts, TrailNetwork } from "../../notices/closures";
import { SWISSTOPO_MAP } from "../../tours/sources";

/**
 * ASTRA's closures on the signposted hiking, mountain bike and cycling routes, as geo.admin.ch's API returns them: closed
 * stretches (`closed_way`) and the ways around them (`detour`), which join the closed one at its ends. The source numbers
 * no route, so closures are matched to tours by their line.
 */

/** Each network's layer on geo.admin.ch. */
export const CLOSURE_LAYERS: Record<TrailNetwork, string> = {
  hiking: "ch.astra.wanderland-sperrungen_umleitungen",
  "mountain-bike": "ch.astra.mountainbikeland-sperrungen_umleitungen",
  cycling: "ch.astra.veloland-sperrungen_umleitungen",
};

const text = z
  .string()
  .nullable()
  .transform((value) => (value?.trim() === "" ? null : (value?.trim() ?? null)));

const featureSchema = z.object({
  featureId: z.union([z.number(), z.string()]),
  geometry: z.object({
    type: z.literal("LineString"),
    coordinates: z.array(z.tuple([z.number(), z.number()]).rest(z.number())).min(1),
  }),
  properties: z.object({
    sperrungen_type: z.enum(["closed_way", "detour"]),
    /** "Closure", "Closure with detour" or "Diversion". */
    sperrungen_type_en: z.string(),
    title_de: text,
    title_en: text,
    title_fr: text,
    title_it: text,
    reason_de: text,
    reason_en: text,
    reason_fr: text,
    reason_it: text,
    duration_de: text,
    duration_en: text,
    duration_fr: text,
    duration_it: text,
    abstract_de: text,
    abstract_en: text,
    abstract_fr: text,
    abstract_it: text,
    file_de: text,
    file_en: text,
    file_fr: text,
    file_it: text,
    url1_link_de: text,
    url1_link_en: text,
    url1_link_fr: text,
    url1_link_it: text,
  }),
});
type Properties = z.infer<typeof featureSchema>["properties"];

const RANGE = /^(\d{2})\.(\d{2})\.(\d{4})\s*(?:[–-]|bis)\s*(\d{2})\.(\d{2})\.(\d{4})$/;

/** The first and last day of "24.08.2026 – 06.08.2027"; null for anything else, such as "bis Mitte 2027". */
export function parsePeriod(dates: string | null): { from: string; to: string } | null {
  const [, day, month, year, toDay, toMonth, toYear] = RANGE.exec(dates ?? "") ?? [];
  return year && month && day && toYear && toMonth && toDay
    ? { from: `${year}-${month}-${day}`, to: `${toYear}-${toMonth}-${toDay}` }
    : null;
}

/** A link of the source, with the spaces in its file names encoded; null for anything that isn't a web address. */
function webAddress(link: string | null): string | null {
  const url = link === null ? null : URL.parse(link);
  return url && /^https?:$/.test(url.protocol) ? url.href : null;
}

const CONTACT = /[\w.+-]+@[\w-]+\.\w+|(?:\+41|\b0)(?:[ /]?\d){9}\b/;
/** Longer lines are sentences, not a contact's name or address. */
const MAX_CONTACT_LINE = 80;

/** A few notices name whom to call, sometimes a private person: the line with the number or address goes, and the one above it. */
export function withoutContacts(words: string | null): string | null {
  const lines = (words ?? "").split(/\r?\n/);
  const isShort = (line: string) => line.length <= MAX_CONTACT_LINE;
  const kept = lines.flatMap((line, i) => {
    if (CONTACT.test(line)) {
      return isShort(line) ? [] : [line.replaceAll(new RegExp(CONTACT, "g"), "…")];
    }
    const next = lines[i + 1] ?? "";
    return CONTACT.test(next) && isShort(next) && isShort(line) ? [] : [line];
  });
  return kept.join("\n").trim() || null;
}

function textsIn(properties: Properties, language: Locale): ClosureTexts {
  const own = (field: "title" | "reason" | "duration" | "abstract" | "file" | "url1_link") =>
    properties[`${field}_${language}`] ?? properties[`${field}_de`];
  return {
    title: own("title") ?? "",
    reason: own("reason") ?? "",
    dates: own("duration") ?? "",
    text: withoutContacts(own("abstract")),
    url: webAddress(own("file")) ?? webAddress(own("url1_link")),
  };
}

function mapPage(network: TrailNetwork, line: readonly LonLat[]): string {
  const middle = line[Math.floor(line.length / 2)] as LonLat;
  const [east, north] = lonLatToLv95(middle).map(Math.round);
  return `${SWISSTOPO_MAP}?lang=de&center=${east},${north}&z=9&topic=ech&layers=${CLOSURE_LAYERS[network]}`;
}

/** The closed trails among a layer's features. Throws when one isn't as expected: the data's format has changed. */
export function parseClosures(features: readonly unknown[], network: TrailNetwork): ClosedTrail[] {
  const parsed = features.map((feature) => featureSchema.parse(feature));
  const detours = new Set(
    parsed.flatMap(({ properties }) => (properties.sperrungen_type === "detour" ? [properties.title_de] : [])),
  );
  return parsed.flatMap(({ featureId, geometry, properties }) => {
    if (properties.sperrungen_type === "detour") {
      return [];
    }
    const line = geometry.coordinates.map(([lon, lat]) => ({ lon, lat }));
    return {
      key: `${network}:${featureId}`,
      closure: {
        network,
        hasDetour: properties.sperrungen_type_en === "Closure with detour" || detours.has(properties.title_de),
        period: parsePeriod(properties.duration_de),
        texts: {
          de: textsIn(properties, "de"),
          fr: textsIn(properties, "fr"),
          it: textsIn(properties, "it"),
          en: textsIn(properties, "en"),
        },
        mapUrl: mapPage(network, line),
      },
      line,
    };
  });
}
