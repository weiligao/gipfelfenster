import type { Rating } from "@/lib/ratings";
import type { Sky } from "@/lib/weather/summary";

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

/** A rating as an icon: its shape tells it apart without colour; `label` names it. */
export function RatingIcon({ rating, label }: { rating: Rating; label?: string }) {
  const style = RATING_STYLE[rating];
  return (
    <svg
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      viewBox="0 0 24 24"
      className={`inline h-5 w-5 shrink-0 ${style.color}`}
    >
      <path d={style.shape} fill="currentColor" />
      <path d={style.mark} fill="none" stroke="white" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** No rating: a grey circle with a question mark; `label` names it. */
export function MissingIcon({ label }: { label: string }) {
  return (
    <svg role="img" aria-label={label} viewBox="0 0 24 24" className="inline h-5 w-5 shrink-0 text-rock-400">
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
const SMALL_SUN = "M8 4a4 4 0 1 1 0 8M8 1v1.5M2.5 8H1M3.3 3.3l1 1";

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
      className="inline h-5 w-5 shrink-0 text-rock-700"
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
