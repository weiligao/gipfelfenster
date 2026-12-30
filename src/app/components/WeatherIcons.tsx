import type { PointKind } from "@/lib/tours/waypoint-kinds";
import type { Rating } from "@/lib/ratings";
import type { Sky } from "@/lib/weather/summary";

/** The size of every icon that sits in text or a table cell, so values and ratings look alike. */
const ICON_SIZE = "h-4 w-4";

const RATING_STYLE: Record<Rating, { color: string; shape: string; mark: string }> = {
  // A circle with a check.
  good: { color: "text-good", shape: "M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19Z", mark: "m7.5 12.5 3 3 6-6.5" },
  // A triangle with an exclamation mark.
  fair: { color: "text-fair", shape: "M12 2.5 22 20.5H2Z", mark: "M12 9v5.5M12 17.5v.01" },
  // An octagon with a cross.
  poor: {
    color: "text-poor",
    shape: "M8 2.5h8l5.5 5.5v8L16 21.5H8L2.5 16V8Z",
    mark: "m8.5 8.5 7 7m0-7-7 7",
  },
};

/** A rating as an icon: its shape tells it apart without color; `label` names it. */
export function RatingIcon({ rating, label }: { rating: Rating; label?: string }) {
  const style = RATING_STYLE[rating];
  return (
    <svg
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      viewBox="0 0 24 24"
      className={`inline-block ${ICON_SIZE} shrink-0 align-middle ${style.color}`}
    >
      <path d={style.shape} fill="currentColor" />
      <path d={style.mark} fill="none" stroke="white" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** No rating: a gray circle with a question mark; `label` names it. */
export function MissingIcon({ label }: { label: string }) {
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox="0 0 24 24"
      className={`inline-block ${ICON_SIZE} shrink-0 align-middle text-rock-400`}
    >
      <title>{label}</title>
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth={1.75} />
      <path
        d="M9.75 9.5a2.25 2.25 0 1 1 3.4 1.95c-.7.4-1.15.95-1.15 1.75M12 16.5v.01"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
      />
    </svg>
  );
}

const CLOUD = "M7 18h10a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 6.6 9.6 4.2 4.2 0 0 0 7 18Z";
const SUN =
  "M12 7.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9ZM12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8";
const SMALL_CLOUD = "M9 20h9a3.5 3.5 0 0 0 .4-7 4.8 4.8 0 0 0-9.3-1.3A3.7 3.7 0 0 0 9 20Z";
/** Its circle ends where the cloud before it begins. */
const SMALL_SUN =
  "M5.73 10.3A3.6 3.6 0 1 1 11.46 6.51M4.04 11.46L3.26 12.24M2.5 7.5L1.5 7.5M4.04 3.54L3.26 2.76M8 2L8 1M11.96 3.54L12.74 2.76";

const SKY_PATHS: Record<Sky, string[]> = {
  clear: [SUN],
  partly: [SMALL_SUN, SMALL_CLOUD],
  overcast: [CLOUD],
  fog: ["M4 9h16M3 13h18M5 17h14"],
  rain: ["M7 14h10a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 6.6 5.6 4.2 4.2 0 0 0 7 14Z", "M8 17l-1 3M12 17l-1 3M16 17l-1 3"],
  snow: [
    "M7 14h10a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 6.6 5.6 4.2 4.2 0 0 0 7 14Z",
    "M8 18.5v.01M12 17.5v.01M16 18.5v.01M10 21v.01M14 21v.01",
  ],
  thunderstorm: ["M7 14h10a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 6.6 5.6 4.2 4.2 0 0 0 7 14Z", "m12.5 14-2 4h3l-2 4"],
};

/** The weather of a half day as a small line icon; named by the text next to it. */
export function SkyIcon({ sky }: { sky: Sky }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`inline-block ${ICON_SIZE} shrink-0 align-middle text-rock-700`}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {SKY_PATHS[sky].map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  );
}

/** A line icon in the style of the others; with `label` it is an image, else decoration. */
function LineIcon({ paths, label, className = "" }: { paths: readonly string[]; label?: string; className?: string }) {
  return (
    <svg
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      viewBox="0 0 24 24"
      className={`inline-block ${ICON_SIZE} shrink-0 align-middle ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {label && <title>{label}</title>}
      {paths.map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  );
}

export type WaypointKind = "access-point" | PointKind;

/** A fir on a slope. */
const FIR_ON_SLOPE = ["M9 2 5.7 7h1.6l-2.8 4.5h9L10.7 7h1.6Z", "M9 11.5v4", "M2.5 20.5c4-4.5 10-7 19-7"];

/** Drawn in a box of 24 by 24, also on the map (`map/waypoints.ts`). */
export const WAYPOINT_PATHS: Record<WaypointKind, string[]> = {
  // A start or end of which only the source's name is known: like a local name.
  "access-point": FIR_ON_SLOPE,
  // A peak with a snowy top.
  summit: ["M3 20 10 6l7 14Z", "M7.5 11h5", "M14 13l2-3 5 10h-4"],
  // A rounded saddle between two peaks.
  pass: ["M2 19 6.5 6.5C8.5 11.5 10 14 12 14s3.5-2.5 5.5-7.5L22 19Z"],
  // A mountain hut: a broad house with a row of windows and a flag on its roof.
  hut: [
    "M2.5 12.5 12 6l9.5 6.5",
    "M5 11v9.5h14V11",
    "M12 6V1.5l4.5 1.5L12 4.5",
    "M8.5 14.5V17",
    "M12 14.5V17",
    "M15.5 14.5V17",
  ],
  // Two steep rock towers with a crack.
  crag: ["M2.5 20.5h19", "M4 20.5 5.5 11 8 8.5l1-5 3-1l2 5.5", "M12 20.5l.5-9L14.5 8l3 1 1 4.5 1.5 7", "M8.5 12v4"],
  // Water falling between two rocks into a pool.
  waterfall: [
    "M2.5 4H7v12",
    "M21.5 4H17v12",
    "M10.3 4v11",
    "M13.7 4v11",
    "M3 20.5c1.5-1.5 3-1.5 4.5 0s3 1.5 4.5 0 3-1.5 4.5 0 3 1.5 4.5 0",
  ],
  // A lake below two peaks.
  lake: ["M3.5 10.5 9 4l3.5 4L15 5.5l5.5 5", "M12 13.5c5 0 9 1.6 9 3.75S17 21 12 21s-9-1.6-9-3.75 4-3.75 9-3.75Z"],
  // A water channel beside a rock face.
  bisse: ["M5 2 2.5 7l2 4.5-2 5L4 22", "M9 7v8.5h12.5V7", "M12.2 11c1-1.1 2-1.1 3 0s2 1.1 3 0"],
  // A gondola hanging from a cable: a rounded cabin, wider at the bottom, with two windows.
  lift: [
    "M3 5.5 21 2.5",
    "M12 4v4.5",
    "M9 8.5h6a3 3 0 0 1 2.9 2.3l1.2 5.1a3.5 3.5 0 0 1-3.4 4.6H8.3a3.5 3.5 0 0 1-3.4-4.6l1.2-5.1A3 3 0 0 1 9 8.5Z",
    "M5.2 14.8h13.6",
    "M12 8.5v6.3",
  ],
  // A train from the front, on its track.
  stop: [
    "M8.5 3h7A3.5 3.5 0 0 1 19 6.5V15a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V6.5A3.5 3.5 0 0 1 8.5 3Z",
    "M5 11h14",
    "M12 3v8",
    "M8.5 14.5h.01",
    "M15.5 14.5h.01",
    "M8.5 18 6 21.5",
    "M15.5 18l2.5 3.5",
  ],
  // Local names are mostly those of alps, slopes and woods.
  place: FIR_ON_SLOPE,
  // A rounded top with an arrow up to it.
  top: ["M3 20c3-6 5.5-8 9-8s6 2 9 8", "M12 9V3", "M9.5 5.5 12 3l2.5 2.5"],
};

/** The kind of a waypoint; `label` names it. */
export function WaypointIcon({ kind, label }: { kind: WaypointKind; label: string }) {
  return <LineIcon paths={WAYPOINT_PATHS[kind]} label={label} className="text-rock-600" />;
}

export type ValueKind =
  | "lightning"
  | "precipitation"
  | "gust"
  | "chill"
  | "temperature"
  | "snowDepth"
  | "freshSnow"
  | "rainBefore"
  | "avalanche"
  | "iceDays";

/** A drop hanging from (x, y), `r` the radius of its round bottom. */
const drop = (x: number, y: number, r: number) =>
  `M${x} ${y}c${0.57 * r} ${0.75 * r} ${r} ${1.29 * r} ${r} ${1.75 * r}a${r} ${r} 0 0 1-${2 * r} 0c0-${0.46 * r} ${0.43 * r}-${r} ${r}-${1.75 * r}Z`;
/** A thermometer on the left, its tube filled up to `level` (y). */
const thermometer = (level: number) => ["M6 14.5V5a2 2 0 1 1 4 0v9.5a4 4 0 1 1-4 0Z", `M8 ${level}v${17 - level}`];

/**
 * A snowflake around (`x`, `y`): three strokes of radius `r` through the center, with a V near
 * each tip where `r` leaves room for one.
 */
const flake = (x: number, y: number, r: number) => {
  const at = (distance: number, degrees: number) => {
    const radians = (degrees * Math.PI) / 180;
    return `${round(x + distance * Math.sin(radians))} ${round(y - distance * Math.cos(radians))}`;
  };
  const paths = [0, 60, 120].map((angle) => `M${at(r, angle)}L${at(r, angle + 180)}`);
  if (r < 7) {
    return paths;
  }
  const branch = r * 0.62;
  const length = r * 0.34;
  for (let angle = 0; angle < 360; angle += 60) {
    const base = at(branch, angle);
    const [bx, by] = base.split(" ").map(Number) as [number, number];
    const end = (side: number) => {
      const radians = ((angle + side * 45) * Math.PI) / 180;
      return `${round(bx + length * Math.sin(radians))} ${round(by - length * Math.cos(radians))}`;
    };
    paths.push(`M${end(-1)}L${base}L${end(1)}`);
  }
  return paths;
};
const round = (value: number) => Math.round(value * 100) / 100;

/** A snow stake on the right with its marks, standing in the snow. */
const SNOW_STAKE = ["M3 20h18", "M3 16h18", "M17 3v17", "M17 6h3", "M17 10h2", "M17 14h3"];
/** A small cloud in the upper left, beside a snow stake, halfway between the top and the snow. */
const SNOW_CLOUD = "M5.5 12h6a3 3 0 0 0 .4-6A4.2 4.2 0 0 0 3.9 6.3 2.9 2.9 0 0 0 5.5 12Z";

const VALUE_PATHS: Record<ValueKind, string[]> = {
  // A lightning bolt.
  lightning: ["M13 2 4 14h7l-1 8 9-12h-7l1-8Z"],
  // Three drops.
  precipitation: [drop(6.5, 2.5, 3), drop(17.5, 2.5, 3), drop(12, 12, 3.2)],
  gust: ["M3 9h11a3 3 0 1 0-3-3", "M3 15h15a3 3 0 1 1-3 3", "M3 12h7"],
  // A thermometer filled low, beside a snowflake.
  chill: [...thermometer(13), "M18 3v8", "M14.5 5l7 4", "M14.5 9l7-4"],
  // A thermometer filled high, beside rising heat.
  temperature: [
    ...thermometer(6),
    "M15 5c-1.2 1.5 1.2 3 0 4.5s1.2 3 0 4.5",
    "M19.5 5c-1.2 1.5 1.2 3 0 4.5s1.2 3 0 4.5",
  ],
  // A snow stake with its marks, standing in the snow, below a cloud: the depth is a forecast.
  snowDepth: [...SNOW_STAKE, SNOW_CLOUD],
  // A snowflake.
  freshSnow: flake(12, 12, 9.5),
  // Three drops fallen onto the ground: the rain of the days before.
  rainBefore: [drop(6.5, 2.5, 2.4), drop(17.5, 2.5, 2.4), drop(12, 10, 2.4), "M3 20h18"],
  // A slope with snow breaking off.
  avalanche: ["M3 20h18V5Z", "M9 9.5l2.5-1", "M12.5 7l2-1.5", "M8 13l1.5-.5"],
  // A thermometer filled low, beside a calendar: the frosty days before.
  iceDays: [...thermometer(13), "M13 6h8v12h-8Z", "M13 9.5h8", "M15.5 4v3", "M18.5 4v3"],
};

/** A half sun on the horizon, below an arrow up or down. */
const HALF_SUN = ["M2.5 20.5h19", "M7 17a5 5 0 0 1 10 0", "M2.5 17h1.5M20 17h1.5M5.3 10.3l1.1 1.1M18.7 10.3l-1.1 1.1"];
const SUN_PATHS = {
  sunrise: [...HALF_SUN, "M12 8.5V2.5", "M9 5.5l3-3 3 3"],
  sunset: [...HALF_SUN, "M12 2.5v6", "M9 5.5l3 3 3-3"],
};

/** Sunrise or sunset, before its time; `label` names it. */
export function SunIcon({ kind, label }: { kind: keyof typeof SUN_PATHS; label: string }) {
  return <LineIcon paths={SUN_PATHS[kind]} label={label} className="text-rock-500" />;
}

/** What a column of values measures, for its header; `label` names it with its unit. */
export function ValueIcon({ kind, label }: { kind: ValueKind; label: string }) {
  return <LineIcon paths={VALUE_PATHS[kind]} label={label} className="text-rock-500" />;
}
