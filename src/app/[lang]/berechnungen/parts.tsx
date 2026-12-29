import type { ReactNode } from "react";
import { ACTIVITY_PROFILES, type ActivityProfile, type Limit } from "@/lib/activities";
import { formatNumber } from "@/lib/format";
import type { Messages } from "@/lib/i18n";
import { TOUR_ACTIVITIES, type TourActivity } from "@/lib/tours/tour";
import { THUNDERSTORM_LPI } from "@/lib/weather/day";

// What the calculations page has in common in every language: the tables and their numbers.
// Every limit comes from the activity profiles, so page and code agree.

export const SKI = ACTIVITY_PROFILES.skitouring;
export const ALPINE = ACTIVITY_PROFILES.mountaineering;
export const ICE = ACTIVITY_PROFILES.ice_climbing;

export const hour = (value: number) => `${String(value).padStart(2, "0")}:00`;

/** One language's words for the limits; numbers come formatted. */
export interface LimitWords {
  /** The tour types as they stand in a sentence: "bei Skitouren", "for ski tours". */
  activities: Record<TourActivity, string>;
  more: string;
  table: {
    limits: string;
    activity: string;
    fair: string;
    poor: string;
    noLimit: string;
    notRated: (activities: string) => string;
    meaning: string;
    onTour: string;
  };
  moreThan: (value: string) => string;
  from: (value: string) => string;
  under: (value: string) => string;
  andColder: (value: string) => string;
  anyPrecipitation: string;
  possibleThunderstorm: string;
  fog: string;
  iceDays: (from: number, to: number) => string;
  fewerIceDays: (value: number) => string;
  level: (value: number) => string;
  fromLevel: (value: number) => string;
}

/** What makes a value fair and poor for one tour type (null: no such limit); null: not rated. */
type Cells = { fair: string | null; poor: string | null };
type LimitsOf = (profile: ActivityProfile) => Cells | null;

function limitsIn(words: LimitWords, number: (value: number) => string) {
  /** Weather limits count above the value. */
  const above = (limit: Limit | null, unit: string): Cells | null =>
    limit && {
      fair: words.moreThan(`${number(limit.fair)} ${unit}`),
      poor: words.moreThan(`${number(limit.poor)} ${unit}`),
    };
  return {
    thunderstorm: ({ weatherLimits: { thunderstorm } }) => {
      if (thunderstorm === null) {
        return null;
      }
      return thunderstorm === "poor"
        ? { fair: null, poor: words.possibleThunderstorm }
        : { fair: words.possibleThunderstorm, poor: words.from(`${number(THUNDERSTORM_LPI)} J/kg`) };
    },
    /** Any precipitation is fair, or poor where the poor limit is 0. */
    precipitation: ({ weatherLimits: { rainMmH } }) => {
      if (!rainMmH) {
        return null;
      }
      return rainMmH.poor === 0
        ? { fair: null, poor: words.anyPrecipitation }
        : { fair: words.anyPrecipitation, poor: words.moreThan(`${number(rainMmH.poor)} mm/h`) };
    },
    gusts: ({ weatherLimits }) => above(weatherLimits.gustKmh, "km/h"),
    /** Wind chill counts at the value and below. */
    windChill: ({ weatherLimits: { windChillC } }) =>
      windChillC && {
        fair: words.andColder(`${number(windChillC.fair)} °C`),
        poor: words.andColder(`${number(windChillC.poor)} °C`),
      },
    heat: ({ weatherLimits }) => above(weatherLimits.heatC, "°C"),
    fog: ({ weatherLimits }) => (weatherLimits.fog ? { fair: words.fog, poor: null } : null),
    snow: ({ snow }) => {
      if (snow?.kind === "need") {
        return { fair: words.under(`${snow.goodFromCm} cm`), poor: words.under(`${snow.fairFromCm} cm`) };
      }
      if (snow?.kind === "hazard") {
        return {
          fair: snow.fairFromCm === snow.poorFromCm ? null : words.from(`${snow.fairFromCm} cm`),
          poor: words.from(`${snow.poorFromCm} cm`),
        };
      }
      return null;
    },
    wetGround: ({ wetGround }) =>
      wetGround && {
        fair: words.from(`${number(wetGround.fairFromMm)} mm`),
        poor: words.from(`${number(wetGround.poorFromMm)} mm`),
      },
    coldSpell: ({ coldSpell }) =>
      coldSpell && {
        fair: words.iceDays(coldSpell.fairFromDays, coldSpell.goodFromDays - 1),
        poor: words.fewerIceDays(coldSpell.fairFromDays),
      },
    avalanche: ({ avalanche }) =>
      avalanche && {
        fair: avalanche.fairFrom === avalanche.poorFrom ? null : words.level(avalanche.fairFrom),
        poor: words.fromLevel(avalanche.poorFrom),
      },
  } satisfies Record<string, LimitsOf>;
}

// Fixed thirds, so every table on the page lines up, whatever its text.
const TABLE = "mt-3 w-full table-fixed border-collapse text-left text-xs";
const CAPTION = "mb-1 text-left text-xs font-semibold text-rock-900";
const HEAD_ROW = "border-b border-rock-200 text-rock-500";
const ROW = "border-b border-rock-100";
const CELL = "py-1 pr-3 align-top";

function LimitCell({ value, noLimit }: { value: string | null; noLimit: string }) {
  return (
    <td className={CELL}>
      {value ?? (
        <>
          <span aria-hidden="true">–</span>
          <span className="sr-only">{noLimit}</span>
        </>
      )}
    </td>
  );
}

/** The number format, lists of tour types and tables of the page in one language. */
export function calculationParts(messages: Messages, words: LimitWords) {
  const number = (value: number) => formatNumber(value, messages.intlLocale);
  const list = new Intl.ListFormat(messages.intlLocale);
  const listed = (activities: TourActivity[]) => list.format(activities.map((activity) => words.activities[activity]));
  /** The tour types a rule applies to, for a sentence. */
  const where = (test: (profile: ActivityProfile) => boolean) =>
    listed(TOUR_ACTIVITIES.filter((activity) => test(ACTIVITY_PROFILES[activity])));
  const limits = limitsIn(words, number);

  /**
   * The limits of one value for every tour type, side by side: tour types with the same limits share
   * a row, and the ones that don't rate it are named below.
   */
  function Limits({ of }: { of: keyof typeof limits }) {
    const names = messages.filters.activities;
    const rows = new Map<string, { activities: TourActivity[]; cells: Cells }>();
    const notRated: TourActivity[] = [];
    for (const activity of TOUR_ACTIVITIES) {
      const cells = limits[of](ACTIVITY_PROFILES[activity]);
      if (!cells) {
        notRated.push(activity);
        continue;
      }
      const key = `${cells.fair ?? ""}|${cells.poor ?? ""}`;
      const row = rows.get(key) ?? { activities: [], cells };
      row.activities.push(activity);
      rows.set(key, row);
    }
    return (
      <>
        <table className={TABLE}>
          <caption className={CAPTION}>{words.table.limits}</caption>
          <colgroup>
            <col className="w-1/3" />
            <col className="w-1/3" />
            <col className="w-1/3" />
          </colgroup>
          <thead>
            <tr className={HEAD_ROW}>
              <th scope="col" className={`${CELL} font-medium`}>
                {words.table.activity}
              </th>
              <th scope="col" className={`${CELL} font-medium`}>
                {words.table.fair}
              </th>
              <th scope="col" className={`${CELL} font-medium`}>
                {words.table.poor}
              </th>
            </tr>
          </thead>
          <tbody>
            {[...rows.values()].map(({ activities, cells }) => (
              <tr key={activities.join()} className={ROW}>
                <th scope="row" className={`${CELL} font-normal text-rock-800`}>
                  {activities.map((activity) => names[activity]).join(", ")}
                </th>
                <LimitCell value={cells.fair} noLimit={words.table.noLimit} />
                <LimitCell value={cells.poor} noLimit={words.table.noLimit} />
              </tr>
            ))}
          </tbody>
        </table>
        {notRated.length > 0 && <p className="mt-1 text-xs text-rock-500">{words.table.notRated(listed(notRated))}</p>}
      </>
    );
  }

  /** What the values mean in practice: a value or range, and what it's like on a tour. */
  function Scale({ value, rows }: { value: string; rows: [string, string][] }) {
    return (
      <table className={TABLE}>
        <caption className={CAPTION}>{words.table.meaning}</caption>
        <colgroup>
          <col className="w-1/3" />
          <col className="w-2/3" />
        </colgroup>
        <thead>
          <tr className={HEAD_ROW}>
            <th scope="col" className={`${CELL} font-medium`}>
              {value}
            </th>
            <th scope="col" className={`${CELL} font-medium`}>
              {words.table.onTour}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([range, meaning]) => (
            <tr key={range} className={ROW}>
              <th scope="row" className={`${CELL} font-normal text-rock-800`}>
                {range}
              </th>
              <td className={CELL}>{meaning}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  /** The longer explanation of a block, folded: model, sources, caveats. */
  function More({ children }: { children: ReactNode }) {
    return (
      <details className="mt-3">
        <summary className="cursor-pointer font-medium text-glacier-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-glacier-600">
          {words.more}
        </summary>
        <div className="mt-2">{children}</div>
      </details>
    );
  }

  return { number, where, Limits, Scale, More };
}
