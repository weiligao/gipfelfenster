import type { TourActivity } from "@/lib/tours/tour";

const circle = (x: number, y: number, r: number) =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0-${2 * r} 0Z`;

// The gear of each type, never a person or a place, so the icons read as one set.
const PATHS: Record<TourActivity, readonly string[]> = {
  // A pair of skis and a pole.
  skitouring: [
    "M2.75 21.5V6.5C2.75 4.5 3.6 3 5 2c1.4 1 2.25 2.5 2.25 4.5v15Z",
    "M10.25 21.5V6.5c0-2 .85-3.5 2.25-4.5 1.4 1 2.25 2.5 2.25 4.5v15Z",
    "M2.75 13.5h4.5",
    "M10.25 13.5h4.5",
    "M20 4v17.5",
    "M18 18h4",
  ],
  // A pair of snowshoes with their webbing.
  snowshoeing: [
    "M6.25 2C8.75 2 10.5 4 10.5 7.5c0 4.5-1.75 8-3 14H5C3.75 15.5 2 12 2 7.5 2 4 3.75 2 6.25 2Z",
    "M17.75 2C20.25 2 22 4 22 7.5c0 4.5-1.75 8-3 14h-2.5c-1.25-6-3-9.5-3-14C13.5 4 15.25 2 17.75 2Z",
    "M2.2 7h8.1",
    "M3 12.5h6.5",
    "M13.7 7h8.1",
    "M14.5 12.5H21",
  ],
  // A hiking boot.
  hiking: ["M5.5 3.5h7V10l6 2.3a3.5 3.5 0 0 1 2.3 3.2V17.5H5.5Z", "M5.5 17.5v3h15.3v-3", "M12.5 7H9.5", "M12.5 10H9.5"],
  // A via ferrata set: two carabiners on one lanyard.
  via_ferrata: [
    "M3 5a2.75 2.75 0 0 1 5.5 0v4A2.75 2.75 0 0 1 3 9Z",
    "M15.5 5A2.75 2.75 0 0 1 21 5v4a2.75 2.75 0 0 1-5.5 0Z",
    "M5.75 11.75 12 17l6.25-5.25",
    circle(12, 19.25, 2.25),
  ],
  // An ice axe.
  mountaineering: ["M6 21.5 14.5 5", "M8 3.5c5-1.5 10 .5 12.5 6.5C17.5 7.5 13.5 6 8.5 6.5Z", "M8.3 17l2 1"],
  // A carabiner with its gate.
  rock_climbing: ["M7.5 9V8a5.25 5.25 0 0 1 10.5 0c0 3-1.2 5-1.7 8.5a4.4 4.4 0 0 1-8.8-.5V15.5", "M7.5 15.5 10.5 9.5"],
  // A pair of ice tools, crossed, with bent shafts.
  ice_climbing: [
    "M4 21.5 7.5 18 17 4.5",
    "M20 21.5 16.5 18 7 4.5",
    "M14.5 3 17 4.5c2.5.5 4.25 2.25 5 5",
    "M9.5 3 7 4.5C4.5 5 2.75 6.75 2 9.5",
  ],
  // A mountain bike.
  mountain_biking: [
    circle(5.75, 16, 3.75),
    circle(18.25, 16, 3.75),
    "M5.75 16 9 9.5h6.5L12 16Z",
    "M8.5 7 12 16",
    "M18.25 16 15 6.5h2.5",
    "M7 7h3",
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
