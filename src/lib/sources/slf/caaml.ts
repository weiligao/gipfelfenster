import { z } from "zod";
import {
  ASPECTS,
  PROBLEM_TYPES,
  type AvalancheProblem,
  type DangerLevel,
  type RegionBulletin,
} from "../../avalanche/bulletin";
import type { RegionShape } from "../../avalanche/regions";

/**
 * SLF's avalanche bulletin in CAAML v6 as GeoJSON (`https://aws.slf.ch/api/bulletin/caaml/<lang>/geojson`):
 * one feature per warning region with its outline, and the region's bulletin as properties.
 * A region without a bulletin (no snow, or not rated) has only its outline and name.
 */

const LEVELS: Record<string, DangerLevel> = { low: 1, moderate: 2, considerable: 3, high: 4, very_high: 5 };

const periodSchema = z.enum(["all_day", "earlier", "later"]);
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
        validTimePeriod: periodSchema.optional(),
        customData: subdivisionSchema.optional(),
      }),
    )
    .optional(),
  avalancheProblems: z
    .array(
      z.object({
        // Missing in the forecast for the day after: the region's aggregation says dry or wet.
        problemType: z.enum(PROBLEM_TYPES).optional(),
        dangerRatingValue: z.string().optional(),
        validTimePeriod: periodSchema.optional(),
        elevation: z.object({ lowerBound: z.string().optional(), upperBound: z.string().optional() }).optional(),
        aspects: z.array(z.enum(ASPECTS)).optional(),
        comment: z.string().optional(),
        customData: z.object({ CH: z.object({ problemID: z.string().optional() }) }).optional(),
      }),
    )
    .optional(),
  customData: z
    .object({
      CH: z.object({
        aggregation: z
          .array(z.object({ category: z.enum(["dry", "wet"]), problemIDs: z.array(z.string()) }))
          .optional(),
      }),
    })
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

/**
 * SLF's text with its line breaks (`<br/>`) as new lines and no other markup: the page shows it as text.
 * The text between tags is kept and every angle bracket dropped, so nested tags ("<scr<b>ipt>") leave none.
 */
export function plainText(html: string): string {
  return html
    .split(/\s*<br\s*\/?>\s*/i)
    .map((line) =>
      line
        .split(/<[^>]*>/)
        .join("")
        .split(/[<>]/)
        .join(""),
    )
    .join("\n")
    .trim();
}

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
  texts: string[];
  /** Every warning region's outline, with or without a bulletin. */
  shapes: RegionShape[];
}

/** The region id without SLF's country prefix: "CH-2224" → "2224", as its PDF link takes it. */
const regionId = (id: string) => id.replace(/^CH-/, "");

export function parseBulletin(raw: unknown): ParsedBulletin {
  const { features } = collectionSchema.parse(raw);
  const texts: string[] = [];
  const textIndex = (comment: string | undefined) => {
    if (!comment) {
      return null;
    }
    const text = plainText(comment);
    const known = texts.indexOf(text);
    return known >= 0 ? known : texts.push(text) - 1;
  };

  const regions: Record<string, RegionBulletin> = {};
  let publishedAt: string | null = null;
  let validTime: ParsedBulletin["validTime"] = null;
  const shapes = features.map(({ geometry, properties }): RegionShape => {
    const [region] = properties.regions;
    const aggregation = properties.customData?.CH.aggregation ?? [];
    // A problem without a type is described as dry or wet avalanches; one in neither group counts as dry.
    const generalType = (id: string | undefined) =>
      aggregation.some((group) => group.category === "wet" && id !== undefined && group.problemIDs.includes(id))
        ? "wet_avalanches"
        : "dry_avalanches";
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
          type: problem.problemType ?? generalType(problem.customData?.CH.problemID),
          level: LEVELS[problem.dangerRatingValue ?? ""] ?? null,
          period: problem.validTimePeriod ?? "all_day",
          lowerM: bound(problem.elevation?.lowerBound),
          upperM: bound(problem.elevation?.upperBound),
          aspects: problem.aspects ?? [],
          text: textIndex(problem.comment),
        })),
      };
      if (properties.publicationTime && (publishedAt === null || properties.publicationTime > publishedAt)) {
        publishedAt = properties.publicationTime;
      }
      validTime ??= properties.validTime ?? null;
    }
    return { id, rings: geometry.coordinates };
  });
  return { publishedAt, validTime, regions, texts, shapes };
}
