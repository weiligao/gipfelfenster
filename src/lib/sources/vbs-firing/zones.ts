import { z } from "zod";
import type { Locale } from "../../i18n";
import type { Polygon } from "../../polygon";
import type { FiringDay, FiringZones } from "../../notices/firing";

/**
 * The Swiss Armed Forces' published firing notices, as geo.admin.ch's API returns them: one feature per danger zone, with
 * its days as parallel lists. The contact's phone number and email address, which it also has, are never read.
 */

export const FIRING_LAYER = "ch.vbs.schiessanzeigen";

/** Null for a zone without a notice. */
const list = <T extends z.ZodType>(item: T) =>
  z
    .array(item)
    .nullable()
    .transform((values) => values ?? []);

/** Empty for a few days with firing. */
const pdf = z
  .url()
  .or(z.literal(""))
  .transform((url) => (url === "" ? null : url));

const featureSchema = z.object({
  featureId: z.string(),
  geometry: z.object({
    type: z.literal("MultiPolygon"),
    coordinates: z.array(z.array(z.array(z.tuple([z.number(), z.number()]).rest(z.number())))),
  }),
  properties: z.object({
    /** Null, like its place and pages, for an outline that belongs to no published range. */
    bezeichnung: z.string().nullable(),
    bezeichnung_ort: z.string().nullable(),
    url_de: z.url().nullable(),
    url_en: z.url().nullable(),
    url_fr: z.url().nullable(),
    url_it: z.url().nullable(),
    belegungsdatum: list(z.string().regex(/^\d{2}\.\d{2}\.\d{4}$/)),
    zeit_von: list(z.string().regex(/^(\d{4})?$/)),
    zeit_bis: list(z.string().regex(/^(\d{4})?$/)),
    pdf_de: list(pdf),
    pdf_en: list(pdf),
    pdf_fr: list(pdf),
    pdf_it: list(pdf),
    /** True on a day without firing, which then has no times. */
    kein_schiessen: list(z.boolean()),
  }),
});
type Properties = z.infer<typeof featureSchema>["properties"];

const isoDate = (date: string) => date.split(".").reverse().join("-");
const clock = (time: string) => `${time.slice(0, 2)}:${time.slice(2)}`;
/** About a meter. */
const rounded = (degrees: number) => Math.round(degrees * 1e5) / 1e5;

/** In order; times that overlap, such as 13:00–17:00 and 13:00–18:00 of two units, become one. */
function joined(times: FiringDay["times"]): FiringDay["times"] {
  const result: FiringDay["times"] = [];
  for (const { from, to } of times.toSorted((a, b) => a.from.localeCompare(b.from))) {
    const last = result.at(-1);
    if (last && from < last.to) {
      last.to = to > last.to ? to : last.to;
    } else {
      result.push({ from, to });
    }
  }
  return result;
}

/** A link per language; one the source lacks is another language's, German first. Null without any. */
function linksIn(own: Record<Locale, string | null | undefined>): Record<Locale, string> | null {
  const { de, en, fr, it } = own;
  const other = de ?? en ?? fr ?? it;
  return other ? { de: de ?? other, en: en ?? other, fr: fr ?? other, it: it ?? other } : null;
}

function firingDays(id: string, properties: Properties): Record<string, FiringDay> {
  const { belegungsdatum: dates, zeit_von, zeit_bis, pdf_de, pdf_en, pdf_fr, pdf_it, kein_schiessen } = properties;
  // A language without any PDF has no list.
  const pdfs = [pdf_de, pdf_en, pdf_fr, pdf_it].filter(({ length }) => length > 0);
  if ([zeit_von, zeit_bis, kein_schiessen, ...pdfs].some(({ length }) => length !== dates.length)) {
    throw new Error(`Zone ${id}: its lists of days and times differ in length`);
  }
  const days: Record<string, FiringDay> = {};
  dates.forEach((date, i) => {
    if (kein_schiessen[i]) {
      return;
    }
    const [from, to] = [zeit_von[i], zeit_bis[i]];
    if (!from || !to) {
      throw new Error(`Zone ${id}: firing on ${date} without its times`);
    }
    const day = (days[isoDate(date)] ??= { times: [], notice: null });
    day.notice ??= linksIn({ de: pdf_de[i], en: pdf_en[i], fr: pdf_fr[i], it: pdf_it[i] });
    day.times.push({ from: clock(from), to: clock(to) });
  });
  for (const day of Object.values(days)) {
    day.times = joined(day.times);
  }
  return days;
}

/** The danger zones with their firing days. Throws when one isn't as expected: the data's format has changed. */
export function parseFiringZones(features: readonly unknown[]): FiringZones {
  const parsed = features.map((feature) => featureSchema.parse(feature));
  const until = parsed
    .flatMap(({ properties }) => properties.belegungsdatum.map(isoDate))
    .sort()
    .at(-1);
  if (until === undefined) {
    // Days without firing are listed too, so there are always some.
    throw new Error(`No days in ${FIRING_LAYER}`);
  }
  const zones = parsed.flatMap(({ featureId, geometry, properties }) => {
    const { bezeichnung: range, bezeichnung_ort: zone } = properties;
    const page = linksIn({
      de: properties.url_de,
      en: properties.url_en,
      fr: properties.url_fr,
      it: properties.url_it,
    });
    const days = firingDays(featureId, properties);
    if (range === null || zone === null || page === null) {
      if (Object.keys(days).length > 0) {
        throw new Error(`Zone ${featureId}: firing without the range's name or page`);
      }
      return [];
    }
    const outline: Polygon[] = geometry.coordinates.map((rings) =>
      rings.map((ring) => ring.map(([lon, lat]): [number, number] => [rounded(lon), rounded(lat)])),
    );
    return [[featureId, { range: range.trim(), zone: zone.trim(), outline, page, days }] as const];
  });
  return { zones: Object.fromEntries(zones), until };
}
