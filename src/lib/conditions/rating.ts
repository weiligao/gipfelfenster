import { rated, type Rated, type Rating, type RatingReason } from "../ratings";
import type { AvalancheLimits, SnowLimits, TemperatureLimits, WetGroundLimits } from "../activities";
import type { PointDanger } from "../avalanche/bulletin";
import { warmest72, type WeatherPointDay } from "../weather/day";

/**
 * snow: the snow depth. avalanche: the region's danger level in the bulletin.
 * wetGround: the rain of the 24 hours before plus half of the 24 before those, mm;
 * wetGroundDay: the rain of the 24 hours before alone, where the earlier 24 aren't known.
 * noRefreeze: the night's coldest hour at the tour's highest point, °C. warmSpell: the warmest
 * hour of the 72 hours before, °C.
 */
export type ConditionsCause = "snow" | "avalanche" | "wetGround" | "wetGroundDay" | "noRefreeze" | "warmSpell";

/**
 * What the activity rates but the forecast doesn't tell for the tour: wetGround, no rain before
 * at any point; wetGroundEarlier, only the last 24 hours of it at some point; refreeze, no
 * night's temperature at the highest point; coldSpell, not all of the 72 hours before at any
 * point.
 */
type UnratedCause = "wetGround" | "wetGroundEarlier" | "refreeze" | "coldSpell";

export type RatedConditions = Rated<ConditionsCause> & { unrated: UnratedCause[] };

/** A point of the tour with its forecast and, where a bulletin covers it, the avalanche danger. */
export type ConditionsPoint = WeatherPointDay & { danger: PointDanger | null };

function byLimits(value: number, fairFrom: number, poorFrom: number): Rating {
  if (value >= poorFrom) {
    return "poor";
  }
  return value >= fairFrom ? "fair" : "good";
}

/**
 * The rating of a snow depth: thin snow is bad where the tour needs it, deep snow where it's a
 * hazard. Where it's needed, thin snow at an access point is fair at worst: you may carry your
 * skis or snowshoes from a green valley to the snow.
 */
function snowRating(depth: number, limits: SnowLimits, kind: ConditionsPoint["kind"]): Rating {
  if (limits.kind === "hazard") {
    return byLimits(depth, limits.fairFromCm, limits.poorFromCm);
  }
  if (depth >= limits.goodFromCm) {
    return "good";
  }
  return depth >= limits.fairFromCm || kind === "access-point" ? "fair" : "poor";
}

/** The rain the ground is still wet from: the last 24 hours, and half of the 24 before them. */
/** The wet ground a day rates: the rain of the last 24 hours, plus half of the 24 before where known. */
export function wetness(day: ConditionsPoint["day"]): { cause: ConditionsCause; value: number } | null {
  if (day.rainBeforeMm === null) {
    return null;
  }
  if (day.rainEarlierMm === null) {
    return { cause: "wetGroundDay", value: day.rainBeforeMm };
  }
  return { cause: "wetGround", value: Math.round((day.rainBeforeMm + day.rainEarlierMm / 2) * 10) / 10 };
}

/**
 * The conditions on the ground: the worst snow over the tour's points decides (the thinnest
 * where the tour needs snow, on a wind-blown summit as in the valley; the deepest where it's a
 * hazard), and so do the highest avalanche danger and the most rain before the tour (wet
 * ground). The refreeze is rated at the tour's highest point, where snow bridges and loose rock
 * are; the cold spell at every point but the access point, which lies below the ice. Null when
 * nothing can be rated: where the tour needs snow, when no point has a snow depth.
 */
export function rateConditions(
  points: readonly ConditionsPoint[],
  limits: {
    snow: SnowLimits | null;
    avalanche: AvalancheLimits | null;
    wetGround: WetGroundLimits | null;
    refreeze: TemperatureLimits | null;
    coldSpell: TemperatureLimits | null;
  },
): RatedConditions | null {
  const snowLimits = limits.snow;
  const known = points.filter((point) => point.day.snowDepthCm !== null);
  if (snowLimits?.kind === "need" && known.length === 0) {
    return null;
  }
  const snow: RatingReason<ConditionsCause>[] = snowLimits
    ? known.map(({ kind, name, elevationM, day }) => {
        const depth = day.snowDepthCm ?? 0;
        return {
          cause: "snow",
          rating: snowRating(depth, snowLimits, kind),
          value: depth,
          point: { kind, name, elevationM },
          half: null,
        };
      })
    : [];
  const avalancheLimits = limits.avalanche;
  const avalanche: RatingReason<ConditionsCause>[] = avalancheLimits
    ? points.flatMap(({ kind, name, elevationM, danger }) =>
        danger
          ? [
              {
                cause: "avalanche",
                rating: byLimits(danger.level, avalancheLimits.fairFrom, avalancheLimits.poorFrom),
                value: danger.level,
                point: { kind, name, elevationM },
                half: null,
              },
            ]
          : [],
      )
    : [];
  const wetLimits = limits.wetGround;
  const wetGround: RatingReason<ConditionsCause>[] = wetLimits
    ? points.flatMap(({ kind, name, elevationM, day }) => {
        const wet = wetness(day);
        return wet === null
          ? []
          : [
              {
                cause: wet.cause,
                rating: byLimits(wet.value, wetLimits.fairFromMm, wetLimits.poorFromMm),
                value: wet.value,
                point: { kind, name, elevationM },
                half: null,
              },
            ];
      })
    : [];
  const reason = (
    cause: ConditionsCause,
    value: number,
    temperatureLimits: TemperatureLimits,
    { kind, name, elevationM }: ConditionsPoint,
  ): RatingReason<ConditionsCause> => ({
    cause,
    rating: byLimits(value, temperatureLimits.fairFromC, temperatureLimits.poorFromC),
    value,
    point: { kind, name, elevationM },
    half: null,
  });
  const refreezeLimits = limits.refreeze;
  const highest = points
    .filter((point) => point.elevationM !== null)
    .reduce<ConditionsPoint | null>(
      (top, point) => (top === null || (point.elevationM ?? 0) > (top.elevationM ?? 0) ? point : top),
      null,
    );
  const night = highest?.day.nightMinC ?? null;
  const refreeze =
    refreezeLimits && highest && night !== null ? [reason("noRefreeze", night, refreezeLimits, highest)] : [];
  const coldLimits = limits.coldSpell;
  const coldSpell: RatingReason<ConditionsCause>[] = coldLimits
    ? points.flatMap((point) => {
        const warmest = point.kind === "access-point" ? null : warmest72(point.day);
        return warmest === null ? [] : [reason("warmSpell", warmest, coldLimits, point)];
      })
    : [];
  const all = [...avalanche, ...wetGround, ...snow, ...refreeze, ...coldSpell];
  if (all.length === 0) {
    return null;
  }
  const unrated: UnratedCause[] = [];
  if (wetLimits && wetGround.length === 0) {
    unrated.push("wetGround");
  } else if (wetGround.some((wet) => wet.cause === "wetGroundDay")) {
    unrated.push("wetGroundEarlier");
  }
  if (refreezeLimits && refreeze.length === 0) {
    unrated.push("refreeze");
  }
  if (coldLimits && coldSpell.length === 0) {
    unrated.push("coldSpell");
  }
  const result = rated(all);
  // The highest danger first, then the warmest, then the most rain, then the worst snow: the
  // thinnest or, as a hazard, the deepest.
  const snowOrder = snowLimits?.kind === "hazard" ? -1 : 1;
  const order = (reason: RatingReason<ConditionsCause>) => {
    if (reason.cause === "snow") {
      return snowOrder * (reason.value ?? 0);
    }
    if (reason.cause === "avalanche") {
      return -100_000 - (reason.value ?? 0);
    }
    if (reason.cause === "noRefreeze" || reason.cause === "warmSpell") {
      return -75_000 - (reason.value ?? 0);
    }
    return -50_000 - (reason.value ?? 0);
  };
  return { ...result, reasons: result.reasons.sort((a, b) => order(a) - order(b)), unrated };
}
