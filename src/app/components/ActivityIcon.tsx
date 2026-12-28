import type { TourActivity } from "@/lib/tours/tour";

const circle = (x: number, y: number, r: number) =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0-${2 * r} 0Z`;

const PATHS: Record<TourActivity, readonly string[]> = {
  // Someone going uphill on skis, with a pole.
  skitouring: [
    circle(14.5, 4, 1.75),
    "M12.5 8.5 9.5 13l4 2 .5 4",
    "M9.5 13 7.5 19.5",
    "M12.5 8.5l2 3 3.5.5",
    "M18.5 9.5 17 18.5",
    "M2.5 21.5 20 18.7c1-.2 1.5-.8 1.5-1.7",
  ],
  // A snowshoe with its webbing.
  snowshoeing: [
    "M12 2c3 0 4.75 2.5 4.75 6.5 0 5-2.25 8-3.75 13h-2c-1.5-5-3.75-8-3.75-13C7.25 4.5 9 2 12 2Z",
    "M7.4 7h9.2",
    "M7.8 12h8.4",
    "M12 7v5",
  ],
  // A hiking boot.
  hiking: ["M5.5 3.5h7V10l6 2.3a3.5 3.5 0 0 1 2.3 3.2V17.5H5.5Z", "M5.5 17.5v3h15.3v-3", "M12.5 7H9.5", "M12.5 10H9.5"],
  // A ladder.
  via_ferrata: ["M7.5 2.5v19", "M16.5 2.5v19", "M7.5 6h9", "M7.5 10h9", "M7.5 14h9", "M7.5 18h9"],
  // A flag on a summit.
  mountaineering: ["M2 20.5 10 8.5l4 6 2-2.5 6 8.5Z", "M10 8.5v-6l5.5 2L10 6.5"],
  // A carabiner with its gate.
  rock_climbing: ["M7.5 9V8a5.25 5.25 0 0 1 10.5 0c0 3-1.2 5-1.7 8.5a4.4 4.4 0 0 1-8.8-.5V15.5", "M7.5 15.5 10.5 9.5"],
  // An ice axe.
  ice_climbing: ["M6 21.5 14.5 5", "M8 3.5c5-1.5 10 .5 12.5 6.5C17.5 7.5 13.5 6 8.5 6.5Z", "M8.3 17l2 1"],
  // A bicycle.
  mountain_biking: [
    circle(5.75, 16, 3.75),
    circle(18.25, 16, 3.75),
    "M5.75 16 9 9.5h6.5L12 16Z",
    "M9 9.5 12 16",
    "M18.25 16 15 6.5h2.5",
    "M7.5 7h3",
  ],
};

/** A tour's type as a small line icon; named by the text next to it. */
export function ActivityIcon({ activity }: { activity: TourActivity }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[activity].map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  );
}
