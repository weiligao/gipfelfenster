import { Fragment, useId, type ReactNode } from "react";
import type { ActivityProfile } from "@/lib/activities";
import type { PointDanger } from "@/lib/avalanche/bulletin";
import { isClimbPoint, wetness, type ConditionsCause, type ConditionsPoint } from "@/lib/conditions/rating";
import { formatAsOf, formatMeters, formatNumber } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { Rated, Rating, RatingReason } from "@/lib/ratings";
import type { Sourced } from "@/lib/sourced";
import { forecastPageUrl } from "@/lib/sources/meteoswiss/forecast-page";
import { stationPageUrl } from "@/lib/sources/meteoswiss/stations";
import { bulletinPdfUrl } from "@/lib/sources/slf/bulletin-link";
import { slfStationUrl } from "@/lib/sources/slf/measurements";
import type { StationSnow } from "@/lib/snow/stations";
import type { WeatherCause } from "@/lib/weather/rating";
import { sky } from "@/lib/weather/summary";
import { MAX_ICE_DAYS, type PointDay, type WeatherPointDay } from "@/lib/weather/day";
import type { RegionReport, TourPoint, TourWeather } from "@/lib/weather/tour";
import { ExternalLink } from "./ExternalLink";
import { Tooltip } from "./Tooltip";
import { MissingIcon, RatingIcon, SkyIcon, ValueIcon, WaypointIcon, type ValueKind } from "./WeatherIcons";

/**
 * What a tour's weather and conditions ratings rest on, in the tour's details: a line per
 * rating with its reasons, and one table of the values at each waypoint (weather for the
 * morning and the afternoon, the conditions for the day) with when the forecast and the
 * bulletin were made and, per waypoint, links to MeteoSwiss's forecast for it or for the
 * village nearby, to its region's avalanche bulletin, and to the station whose snow depth is
 * shown as measured; below it, what the conditions rate but couldn't for the tour. The table
 * has a column for each value the tour type's rating uses, and on ski and snowshoe tours the
 * measured and fresh snow next to the forecast depth.
 */

/** The page that explains travel time and ratings. */
export const CALCULATIONS_PATH = "/berechnungen";

type Point = Pick<WeatherPointDay, "kind" | "name" | "elevationM">;
type Cause = WeatherCause | ConditionsCause;

function elevation(point: Point, messages: Messages) {
  return point.elevationM === null ? "" : formatMeters(point.elevationM, messages.intlLocale);
}

function pointName(point: Point, messages: Messages) {
  const text = messages.tour;
  return fill(text.point, {
    kind: text.pointKinds[point.kind],
    name: point.name,
    elevation: elevation(point, messages),
  }).replace(/, $/, "");
}

function reasonText(reason: RatingReason<Cause>, messages: Messages) {
  const value = reason.value === null ? "" : formatNumber(reason.value, messages.intlLocale);
  return fill(messages.tour.at, {
    what: fill(messages.tour.causes[reason.cause], { value }),
    point: pointName(reason.point, messages),
  });
}

/** The rating word and its main reason, e.g. "Schlecht: Böen 78 km/h (Pass Oberalppass, 2'044 m)". */
export function ratingSummary(rated: Rated<Cause>, messages: Messages) {
  const word = messages.tour.ratings[rated.rating];
  const [main] = rated.reasons;
  return main ? `${word}: ${reasonText(main, messages)}` : word;
}

/**
 * One rating as a value in the details, below its label: icon and word, then its reasons (one
 * line, or a list when there are more), or why the rating is missing.
 */
export function RatingValue({
  rated,
  missing,
  messages,
}: {
  rated: Rated<Cause> | null;
  /** Why there is no rating; shown when `rated` is null. */
  missing: string;
  messages: Messages;
}) {
  if (!rated) {
    return (
      <p className="flex items-center gap-1.5">
        <MissingIcon label={messages.tour.missing} />
        <span>{missing}</span>
      </p>
    );
  }
  const [main, ...more] = rated.reasons;
  return (
    <>
      <p className="flex items-center gap-1.5">
        <RatingIcon rating={rated.rating} />
        <span>{messages.tour.ratings[rated.rating]}</span>
      </p>
      {main && more.length === 0 && <p className="mt-0.5">{reasonText(main, messages)}</p>}
      {more.length > 0 && (
        <ul className="mt-0.5 list-disc space-y-0.5 pl-4">
          {rated.reasons.map((reason) => (
            <li key={`${reason.cause}-${reason.point.name}-${reason.half}`}>{reasonText(reason, messages)}</li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Where the climbing is, its ice days in a row: "≥ 3" where the count reaches days not known, or the cap. */
function iceDaysValue(point: ConditionsPoint, messages: Messages): ReactNode {
  const ice = isClimbPoint(point) ? point.day.iceDays : null;
  if (ice === null) {
    return number(null, messages);
  }
  const atLeast = !ice.complete || ice.count === MAX_ICE_DAYS;
  return `${atLeast ? "≥ " : ""}${formatNumber(ice.count, messages.intlLocale)}`;
}

function number(value: number | null, messages: Messages): ReactNode {
  if (value === null) {
    return (
      <>
        <span aria-hidden="true">–</span>
        <span className="sr-only">{messages.common.unknown}</span>
      </>
    );
  }
  return formatNumber(value, messages.intlLocale);
}

const cell = "w-8 px-0.5 py-1 text-center align-middle";
/** The wide table's values, a little wider apart than on phones. */
const wideCell = "w-10 px-1 py-1 text-center align-middle";
/** The first day column: a line marks where the weather ends. */
const snowStart = "border-l border-rock-200";
/** Where a group of columns starts in the wide table. */
const groupStart = "border-l border-rock-200 pl-2";

type Column = { key: string; icon: ValueKind | "sky"; label: string };
type Half = PointDay["halves"][number];
type HalfColumn = Column & { value: (half: Half) => number | null };
type DayColumn = Column & { value: (point: TourPoint) => ReactNode };

/** The columns that show a cause's value; a likely thunderstorm and fog show in the sky too. */
const CAUSE_COLUMNS: Record<Cause, readonly string[]> = {
  thunderstorm: ["sky", "lightning"],
  thunderstormRisk: ["lightning"],
  precipitation: ["precipitation"],
  gust: ["gust"],
  cold: ["chill"],
  heat: ["temperature"],
  fog: ["sky"],
  snow: ["snowDepth"],
  wetGround: ["rainBefore"],
  wetGroundDay: ["rainBefore"],
  avalanche: ["avalanche"],
  iceDays: ["iceDays"],
};

type Mark = { rating: Exclude<Rating, "good">; reason: string };
const pointKey = (point: Point) => `${point.kind}-${point.name}-${point.elevationM}`;
const cellKey = (point: Point, half: 0 | 1 | null, column: string) => `${pointKey(point)}|${half}|${column}`;

/** Each cell whose value is fair or poor by its limit: the worst rating there, and why. */
function marksOf(weather: TourWeather, messages: Messages): Map<string, Mark> {
  const marks = new Map<string, Mark>();
  const flagged: RatingReason<Cause>[] = [...weather.weather.flagged, ...(weather.conditions?.flagged ?? [])];
  for (const reason of flagged) {
    if (reason.rating === "good") {
      continue;
    }
    for (const column of CAUSE_COLUMNS[reason.cause]) {
      const key = cellKey(reason.point, reason.half, column);
      const known = marks.get(key);
      if (!known || (known.rating === "fair" && reason.rating === "poor")) {
        marks.set(key, { rating: reason.rating, reason: reasonText(reason, messages) });
      }
    }
  }
  return marks;
}

/** A marked cell: tinted and bold, so it doesn't rest on color alone. */
const MARK_STYLE: Record<Mark["rating"], string> = {
  fair: "bg-fair/15 font-semibold text-rock-900",
  poor: "bg-poor/15 font-semibold text-rock-900",
};

/**
 * A value cell, marked when its value is fair or poor: tint, weight, the rating read out, and a
 * dotted line, as the value then opens a note that says why.
 */
function ValueCell({
  label,
  mark,
  messages,
  className,
  rowSpan,
  children,
}: {
  /** The column's name, which names the note. */
  label: string;
  mark: Mark | undefined;
  messages: Messages;
  className: string;
  rowSpan?: number;
  children: ReactNode;
}) {
  const id = useId();
  if (!mark) {
    return (
      <td rowSpan={rowSpan} className={className}>
        {children}
      </td>
    );
  }
  const rating = messages.tour.ratings[mark.rating];
  return (
    <td rowSpan={rowSpan} data-rating={mark.rating} className={`${className} ${MARK_STYLE[mark.rating]}`}>
      <Tooltip
        id={id}
        look="cell"
        label={label}
        closeLabel={messages.common.close}
        trigger={
          <>
            {children}
            <span className="sr-only"> ({rating})</span>
          </>
        }
      >
        {`${rating}: ${mark.reason}`}
      </Tooltip>
    </td>
  );
}

/**
 * The table's columns for a tour type: those of the values its rating uses, and where the tour
 * needs snow, the measured and fresh snow that help judge the forecast depth.
 */
function columnsOf(profile: ActivityProfile, messages: Messages) {
  const labels = messages.tour.columns;
  const limits = profile.weatherLimits;
  const needsSnow = profile.snow?.kind === "need";
  const show = <T,>(when: boolean, column: T): T[] => (when ? [column] : []);
  const halfColumns: HalfColumn[] = [
    ...show<HalfColumn>(limits.thunderstorm !== null, {
      key: "lightning",
      icon: "lightning",
      label: labels.lightning,
      value: (half) => half.maxLpi,
    }),
    { key: "precipitation", icon: "precipitation", label: labels.precipitation, value: (half) => half.rainMmH },
    { key: "gust", icon: "gust", label: labels.gust, value: (half) => half.gustKmh },
    { key: "chill", icon: "chill", label: labels.chill, value: (half) => half.windChillC },
    ...show<HalfColumn>(limits.heatC !== null, {
      key: "temperature",
      icon: "temperature",
      label: labels.temperature,
      value: (half) => half.maxTempC,
    }),
  ];
  const dayColumns: DayColumn[] = [
    ...show<DayColumn>(needsSnow, {
      key: "measuredSnow",
      icon: "measuredSnow",
      label: labels.measuredSnow,
      value: (point) => number(point.measured?.value.depthCm ?? null, messages),
    }),
    ...show<DayColumn>(profile.snow !== null, {
      key: "snowDepth",
      icon: "snowDepth",
      label: labels.snowDepth,
      value: (point) => number(point.day.snowDepthCm, messages),
    }),
    ...show<DayColumn>(needsSnow, {
      key: "freshSnow",
      icon: "freshSnow",
      label: labels.freshSnow,
      value: (point) => number(point.day.freshSnowCm, messages),
    }),
    ...show<DayColumn>(profile.wetGround !== null, {
      key: "rainBefore",
      icon: "rainBefore",
      label: labels.rainBefore,
      value: (point) => number(wetness(point.day)?.value ?? null, messages),
    }),
    ...show<DayColumn>(profile.coldSpell !== null, {
      key: "iceDays",
      icon: "iceDays",
      label: labels.iceDays,
      value: (point) => iceDaysValue(point, messages),
    }),
    ...show<DayColumn>(profile.avalanche !== null, {
      key: "avalanche",
      icon: "avalanche",
      label: labels.avalanche,
      value: (point) => <DangerValue danger={point.danger} messages={messages} />,
    }),
  ];
  return { halfColumns, dayColumns };
}

function ColumnHeading({
  column,
  wide = false,
  className = "",
}: {
  column: Column;
  wide?: boolean;
  className?: string;
}) {
  return (
    <th scope="col" title={column.label} className={`${wide ? wideCell : cell} font-normal ${className}`}>
      {column.icon === "sky" ? (
        <span className="sr-only">{column.label}</span>
      ) : (
        <span className="inline-flex justify-center">
          <ValueIcon kind={column.icon} label={column.label} />
        </span>
      )}
    </th>
  );
}

/** What the icons in the column heads mean, in a note, so it takes no room until asked for. */
function Legend({ columns, messages }: { columns: readonly Column[]; messages: Messages }) {
  const text = messages.tour;
  return (
    // Not a paragraph: the note is a div, which HTML doesn't allow in one.
    <div>
      <Tooltip id={useId()} label={text.legend} closeLabel={messages.common.close} align="start" trigger={text.legend}>
        <ul className="space-y-1">
          {columns.map(({ key, icon, label }) =>
            icon === "sky" ? null : (
              <li key={key} className="flex items-start gap-1.5">
                <ValueIcon kind={icon} />
                <span>{label}</span>
              </li>
            ),
          )}
        </ul>
      </Tooltip>
    </div>
  );
}

/** The links under a waypoint's name: one per line, each at least 24 px high (WCAG 2.5.8), as they sit right below each other. */
const WAYPOINT_LINK =
  "inline-block min-h-6 py-0.5 font-normal text-glacier-600 underline underline-offset-2 hover:text-glacier-800";

/** The station's snow depth at its source: MeteoSwiss's measured values, or SLF's White Risk. */
function stationUrl(station: StationSnow, language: "de" | "en") {
  return station.network === "meteoswiss-automatic" || station.network === "meteoswiss-manual"
    ? stationPageUrl(station.network, station.code, language)
    : slfStationUrl(station.network, station.code, language);
}

/**
 * A waypoint's icon, name and elevation, and below them the links to its MeteoSwiss forecast, to
 * its region's avalanche bulletin and to the station whose snow depth the table shows.
 */
function WaypointName({
  point,
  region,
  messages,
}: {
  point: TourPoint;
  region: RegionReport | null;
  messages: Messages;
}) {
  const text = messages.tour;
  const page = point.forecastPage;
  const language = messages.intlLocale.startsWith("de") ? "de" : "en";
  return (
    <span className="flex items-center gap-1.5">
      <span className="shrink-0">
        <WaypointIcon kind={point.kind} label={text.pointKinds[point.kind]} />
      </span>
      <span>
        <span className="block font-medium">
          {point.name}
          {point.elevationM !== null && (
            <>
              , <span className="whitespace-nowrap">{elevation(point, messages)}</span>
            </>
          )}
        </span>
        {page && (
          <span className="block">
            <ExternalLink href={forecastPageUrl(page.place, language)} messages={messages} className={WAYPOINT_LINK}>
              {fill(text.forecastLink, { place: page.locality ?? point.name })}
            </ExternalLink>
          </span>
        )}
        {region && (
          <span className="block">
            <ExternalLink href={bulletinPdfUrl(region.id, language)} messages={messages} className={WAYPOINT_LINK}>
              {fill(text.avalanche.link, { region: region.name })}
            </ExternalLink>
          </span>
        )}
        {point.measured && (
          <span className="block">
            <ExternalLink
              href={stationUrl(point.measured.value, language)}
              messages={messages}
              className={WAYPOINT_LINK}
            >
              {fill(text.measuredLink, { name: point.measured.value.name })}
            </ExternalLink>
          </span>
        )}
      </span>
    </span>
  );
}

/**
 * The weather icon, titled "Sonnig (Pass Oberalppass, 2'044 m)". A marked one has no title: its
 * note (fog, thunderstorm) already names the weather and the place.
 */
function SkyCell({
  code,
  point,
  mark,
  messages,
  wide = false,
  className = "",
}: {
  code: number;
  point: Point;
  mark: Mark | undefined;
  messages: Messages;
  wide?: boolean;
  className?: string;
}) {
  const pointSky = sky(code);
  const label = messages.tour.sky[pointSky];
  return (
    <ValueCell
      label={messages.tour.columns.sky}
      mark={mark}
      messages={messages}
      className={`${wide ? wideCell : cell} ${className}`}
    >
      {/* A block flex box: an inline one sits on the text baseline, a little above the numbers' middle. */}
      <span
        className={`flex items-center justify-center ${mark ? "border-b border-dotted border-rock-500" : ""}`}
        title={mark ? undefined : fill(messages.tour.at, { what: label, point: pointName(point, messages) })}
      >
        <SkyIcon sky={pointSky} />
      </span>
      <span className="sr-only">{label}</span>
    </ValueCell>
  );
}

/** "3−" for SLF's level 3 minus. */
function levelText(level: number, subdivision: PointDanger["subdivision"], messages: Messages) {
  return `${level}${subdivision ? messages.tour.avalanche.subdivisions[subdivision] : ""}`;
}

/**
 * A waypoint's avalanche danger: its region's level ("3−"), with the level's name read out. The
 * core zones and details are in SLF's bulletin, linked under each waypoint.
 */
function DangerValue({ danger, messages }: { danger: PointDanger | null; messages: Messages }) {
  if (danger === null) {
    return number(null, messages);
  }
  const text = messages.tour.avalanche;
  const level = levelText(danger.level, danger.subdivision, messages);
  const label = fill(text.level, { word: text.levels[danger.level], level });
  return (
    <>
      <span aria-hidden="true" className="whitespace-nowrap">
        {level}
      </span>
      <span className="sr-only">{label}</span>
    </>
  );
}

/**
 * The values at each waypoint: weather for the morning and the afternoon, the conditions for
 * the day, and when the forecast was made; the columns are the tour type's (`columnsOf`). From
 * sm up one row per waypoint, with a group of columns each for the morning, the afternoon and
 * the day; below sm, where that is too wide, a row with the waypoint's name, then a row each
 * for the morning and the afternoon. Only one of the two tables is displayed.
 */
export function WaypointTable({
  weather,
  profile,
  messages,
}: {
  weather: Sourced<TourWeather>;
  profile: ActivityProfile;
  messages: Messages;
}) {
  const text = messages.tour;
  const { halfColumns, dayColumns } = columnsOf(profile, messages);
  const weatherColumns: Column[] = [{ key: "sky", icon: "sky", label: text.columns.sky }, ...halfColumns];
  const halves = [
    { label: text.halves.morning, group: text.weatherHalves.morning },
    { label: text.halves.afternoon, group: text.weatherHalves.afternoon },
  ];
  const points = weather.value.points;
  const avalanche = weather.value.avalanche;
  const regions = new Map((avalanche?.value ?? []).map((region) => [region.id, region]));
  const regionOf = (point: ConditionsPoint) => (point.danger && regions.get(point.danger.regionId)) ?? null;
  const key = pointKey;
  const marks = marksOf(weather.value, messages);
  const markAt = (point: Point, half: 0 | 1 | null, column: string) => marks.get(cellKey(point, half, column));
  const groups = [...halves.map((half) => half.group), ...(dayColumns.length > 0 ? [text.conditions] : [])];
  return (
    <div className="space-y-3 sm:w-fit sm:max-w-full">
      {/* sm and up: one row per waypoint. */}
      <table className="hidden border-collapse text-left tabular-nums sm:table">
        <thead>
          <tr className="text-rock-500">
            <td />
            {groups.map((heading, index) => (
              <th
                key={heading}
                scope="colgroup"
                colSpan={index < 2 ? weatherColumns.length : dayColumns.length}
                className={`${groupStart} pb-3 text-center font-medium`}
              >
                {heading}
              </th>
            ))}
          </tr>
          <tr className="text-rock-500">
            <td />
            {[0, 1].map((half) =>
              weatherColumns.map((column, index) => (
                <ColumnHeading
                  key={`${half}-${column.key}`}
                  column={column}
                  className={index === 0 ? groupStart : ""}
                />
              )),
            )}
            {dayColumns.map((column, index) => (
              <ColumnHeading key={column.key} column={column} wide className={index === 0 ? groupStart : ""} />
            ))}
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={key(point)} className="border-t border-rock-200 text-rock-700">
              <th scope="row" className="min-w-56 py-1.5 pr-4 text-left align-middle font-normal text-rock-800">
                <WaypointName point={point} region={regionOf(point)} messages={messages} />
              </th>
              {point.day.halves.map((values, index) => {
                const half = index === 0 ? 0 : 1;
                return (
                  <Fragment key={half}>
                    <SkyCell
                      code={values.code}
                      point={point}
                      mark={markAt(point, half, "sky")}
                      messages={messages}
                      wide
                      className={groupStart}
                    />
                    {halfColumns.map((column) => (
                      <ValueCell
                        key={column.key}
                        label={column.label}
                        mark={markAt(point, half, column.key)}
                        messages={messages}
                        className={wideCell}
                      >
                        {number(column.value(values), messages)}
                      </ValueCell>
                    ))}
                  </Fragment>
                );
              })}
              {dayColumns.map((column, index) => (
                <ValueCell
                  key={column.key}
                  label={column.label}
                  mark={markAt(point, null, column.key)}
                  messages={messages}
                  className={`${wideCell} ${index === 0 ? groupStart : ""}`}
                >
                  {column.value(point)}
                </ValueCell>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {/* Below sm: the name on its own row, then the morning and the afternoon. */}
      <table className="w-full border-collapse text-left tabular-nums sm:hidden">
        <thead>
          <tr className="text-rock-500">
            <td />
            {weatherColumns.map((column) => (
              <ColumnHeading key={column.key} column={column} />
            ))}
            {dayColumns.map((column, index) => (
              <ColumnHeading key={column.key} column={column} className={index === 0 ? snowStart : ""} />
            ))}
          </tr>
        </thead>
        {points.map((point) => (
          <tbody key={key(point)} className="border-t border-rock-200">
            <tr>
              <th
                scope="rowgroup"
                colSpan={1 + weatherColumns.length + dayColumns.length}
                className="pt-1.5 pb-0.5 text-left align-top font-normal text-rock-800"
              >
                <WaypointName point={point} region={regionOf(point)} messages={messages} />
              </th>
            </tr>
            {point.day.halves.map((values, index) => {
              const half = index === 0 ? 0 : 1;
              const label = halves[half];
              return (
                <tr key={label?.label} className="text-rock-700">
                  <th scope="row" className="py-1 pr-1 pl-4 align-middle font-normal whitespace-nowrap">
                    {label?.label}
                  </th>
                  <SkyCell code={values.code} point={point} mark={markAt(point, half, "sky")} messages={messages} />
                  {halfColumns.map((column) => (
                    <ValueCell
                      key={column.key}
                      label={column.label}
                      mark={markAt(point, half, column.key)}
                      messages={messages}
                      className={cell}
                    >
                      {number(column.value(values), messages)}
                    </ValueCell>
                  ))}
                  {half === 0 &&
                    dayColumns.map((column, columnIndex) => (
                      <ValueCell
                        key={column.key}
                        label={column.label}
                        mark={markAt(point, null, column.key)}
                        messages={messages}
                        rowSpan={2}
                        className={`${cell} ${columnIndex === 0 ? snowStart : ""}`}
                      >
                        {column.value(point)}
                      </ValueCell>
                    ))}
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
      <Legend columns={[...halfColumns, ...dayColumns]} messages={messages} />
      <div className="text-rock-500 sm:text-right">
        <p>{fill(text.forecastSource, { time: formatAsOf(weather.asOf, messages.intlLocale) })}</p>
        {profile.avalanche && (
          <p>
            {avalanche
              ? fill(text.avalanche.source, { time: formatAsOf(avalanche.asOf, messages.intlLocale) })
              : text.avalanche.noBulletin}
          </p>
        )}
        {weather.value.conditions?.unrated.map((cause) => (
          <p key={cause}>{text.unrated[cause]}</p>
        ))}
      </div>
    </div>
  );
}
