import { z } from "zod";
import { ASPECTS, type AvalancheProblem, type DangerLevel, type RegionBulletin } from "../../avalanche/bulletin";
import type { RegionShape } from "../../avalanche/regions";

/**
 * SLF's avalanche bulletin in CAAML v6 as GeoJSON (`https://aws.slf.ch/api/bulletin/caaml/<lang>/geojson`):
 * one feature per warning region with its outline, and the region's bulletin as properties.
 * A region without a bulletin (no snow, or not rated) has only its outline and name.
 *
 * Only what the matching needs is read: levels, elevations and aspects. Problem types, texts and the
 * weather are left to SLF's PDF, linked under each waypoint; zod drops the fields not listed here.
 */

const LEVELS: Record<string, DangerLevel> = { low: 1, moderate: 2, considerable: 3, high: 4, very_high: 5 };

const subdivisionSchema = z.object({ CH: z.object({ subdivision: z.enum(["minus", "neutral", "plus"]).optional() }) });

const propertiesSchema = z.object({
  regions: z.array(z.object({ regionID: z.string(), name: z.string() })).min(1),
  publicationTime: z.string().optional(),
  validTime: z.object({ startTime: z.string(), endTime: z.string() }).optional(),
  dangerRatings: z
    .array(
      z.object({
        // Besides the five levels, CAAML has "no_snow" and "no_rating": the region has no level then.
        mainValue: z.string(),
        customData: subdivisionSchema.optional(),
      }),
    )
    .optional(),
  avalancheProblems: z
    .array(
      z.object({
        dangerRatingValue: z.string().optional(),
        elevation: z.object({ lowerBound: z.string().optional(), upperBound: z.string().optional() }).optional(),
        aspects: z.array(z.enum(ASPECTS)).optional(),
      }),
    )
    .optional(),
});

const collectionSchema = z.object({
  features: z.array(
    z.object({
      geometry: z.object({
        type: z.literal("Polygon"),
        coordinates: z.array(z.array(z.tuple([z.number(), z.number()]))),
      }),
      properties: propertiesSchema,
    }),
  ),
});

/** "2200" → 2200; a "treeline" bound or anything else unreadable counts as no bound. */
function bound(value: string | undefined): number | null {
  const meters = Number(value);
  return value !== undefined && Number.isFinite(meters) ? meters : null;
}

export interface ParsedBulletin {
  /** When the bulletin was published (ISO); null when no region has one. */
  publishedAt: string | null;
  /** Its validity, to check it covers the day asked for; null when no region has one. */
  validTime: { startTime: string; endTime: string } | null;
  regions: Record<string, RegionBulletin>;
  /** Every warning region's outline, with or without a bulletin. */
  shapes: RegionShape[];
}

/** The region id without SLF's country prefix: "CH-2224" → "2224", as its PDF link takes it. */
const regionId = (id: string) => id.replace(/^CH-/, "");

const namesSchema = z.object({
  features: z.array(z.object({ properties: propertiesSchema.pick({ regions: true }) })),
});

/** Region id → its name in the language of the file. */
export function parseRegionNames(raw: unknown): Map<string, string> {
  const regions = namesSchema.parse(raw).features.flatMap(({ properties }) => properties.regions);
  return new Map(regions.map(({ regionID, name }) => [regionId(regionID), name]));
}

export function parseBulletin(raw: unknown): ParsedBulletin {
  const { features } = collectionSchema.parse(raw);
  const regions: Record<string, RegionBulletin> = {};
  let publishedAt: string | null = null;
  let validTime: ParsedBulletin["validTime"] = null;
  const shapes = features.map(({ geometry, properties }): RegionShape => {
    const [region] = properties.regions;
    const id = regionId(region?.regionID ?? "");
    // On spring days a morning and an afternoon level: the worse one counts.
    const ratings = (properties.dangerRatings ?? []).flatMap((rating) => {
      const level = LEVELS[rating.mainValue];
      return level ? [{ level, subdivision: rating.customData?.CH.subdivision ?? null }] : [];
    });
    const worst = ratings.reduce<(typeof ratings)[number] | null>(
      (max, rating) => (max === null || rating.level > max.level ? rating : max),
      null,
    );
    if (region && worst) {
      regions[id] = {
        name: region.name,
        level: worst.level,
        subdivision: worst.subdivision,
        problems: (properties.avalancheProblems ?? []).map((problem): AvalancheProblem => ({
          level: LEVELS[problem.dangerRatingValue ?? ""] ?? null,
          lowerM: bound(problem.elevation?.lowerBound),
          upperM: bound(problem.elevation?.upperBound),
          aspects: problem.aspects ?? [],
        })),
      };
      if (properties.publicationTime && (publishedAt === null || properties.publicationTime > publishedAt)) {
        publishedAt = properties.publicationTime;
      }
      validTime ??= properties.validTime ?? null;
    }
    return { id, rings: geometry.coordinates };
  });
  return { publishedAt, validTime, regions, shapes };
}
