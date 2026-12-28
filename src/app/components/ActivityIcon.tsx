import type { TourActivity } from "@/lib/tours/tour";

const BOOT =
  "M5 8C9.5 9.5 14.5 8 18.5 3.5L22.5 5.5C22 11 25 14 30 17.5C35 20.5 42 21.5 44 26C45 28.5 45 30 45 32H4C3.5 26 6.5 17 5 8Z";

// The gear of each type, never a person or a place, so the icons read as one set.
const PATHS: Record<TourActivity, readonly string[]> = {
  // A pair of skis with their bindings, between their poles.
  skitouring: [
    "M16.5 2L18.5 2C20.5 3.5 21.3 6 21.3 10C21.3 17 20.3 20 20.3 26C20.3 33 21 37 21 42L19.5 46L15.5 46L14 42C14 37 14.7 33 14.7 26C14.7 20 13.7 17 13.7 10C13.7 6 14.5 3.5 16.5 2Z",
    "M14.6 11.5L17.5 14.5L20.4 11.5",
    "M15 25.5h5M15 31.5h5",
    "M29.5 2L31.5 2C33.5 3.5 34.3 6 34.3 10C34.3 17 33.3 20 33.3 26C33.3 33 34 37 34 42L32.5 46L28.5 46L27 42C27 37 27.7 33 27.7 26C27.7 20 26.7 17 26.7 10C26.7 6 27.5 3.5 29.5 2Z",
    "M27.6 11.5L30.5 14.5L33.4 11.5",
    "M28 25.5h5M28 31.5h5",
    "M6 6v40M3 39.5h6M42 6v40M39 39.5h6",
  ],
  // A pair of snowshoes with a waist, as modern ones have.
  snowshoeing: [
    "M12.5 2C16 2 18.5 3 19.5 6C20.8 10 21.8 13 21.8 17C21.8 21.5 19.3 23.5 19.3 28C19.3 31 20.6 32.5 20.6 36C20.6 39.5 19.5 42 18.5 43.5L12.5 46L6.5 43.5C5.5 42 4.4 39.5 4.4 36C4.4 32.5 5.7 31 5.7 28C5.7 23.5 3.2 21.5 3.2 17C3.2 13 4.2 10 5.5 6C6.5 3 9 2 12.5 2Z",
    "M8.5 17C8.5 11 9.5 7.5 12.5 7.5C15.5 7.5 16.5 11 16.5 17",
    "M3.5 18.5L21.5 18.5",
    "M9 28L9 33C9 38 16 38 16 33L16 28",
    "M9 28L16 28",
    "M35.5 2C39 2 41.5 3 42.5 6C43.8 10 44.8 13 44.8 17C44.8 21.5 42.3 23.5 42.3 28C42.3 31 43.6 32.5 43.6 36C43.6 39.5 42.5 42 41.5 43.5L35.5 46L29.5 43.5C28.5 42 27.4 39.5 27.4 36C27.4 32.5 28.7 31 28.7 28C28.7 23.5 26.2 21.5 26.2 17C26.2 13 27.2 10 28.5 6C29.5 3 32 2 35.5 2Z",
    "M31.5 17C31.5 11 32.5 7.5 35.5 7.5C38.5 7.5 39.5 11 39.5 17",
    "M26.5 18.5L44.5 18.5",
    "M32 28L32 33C32 38 39 38 39 33L39 28",
    "M32 28L39 28",
  ],
  // A hiking boot.
  hiking: [
    BOOT,
    "M17 12.5 23 10.5M20 18 26 14.5M26 21.5 31 18",
    "M4 32v5a2.5 2.5 0 0 0 2.5 2.5H14l2-2.5h4l2 2.5h5l2-2.5h4l2 2.5h6a4 4 0 0 0 4-4V32",
    "M4.5 25C10 24 13 27 14 32M36 32C36 28 38.5 25 42 23.5",
  ],
  // A via ferrata set: two carabiners on lanyards that meet at the shock absorber, with its loop.
  via_ferrata: [
    "M2.5 8.5C3.5 5 6 2.5 8.5 2.5C11 2.5 11.8 4 11.5 7L10.5 16.5H6Z",
    "M14 7.5C15 4 17.5 1.5 20 1.5C22.5 1.5 23.3 3 23 6L22 15.5H17.5Z",
    "M8.5 16.5C8.5 30 12 45 23 45 28 45 31 43 33 40.5",
    "M19.5 15.5C18.5 28 18.5 37 23 45",
    "M37 33.5C41 33.5 45 36 45 38.5 44 42.5 40 45 36.5 44.5L33 40.5Z",
    "M39.5 33.5 38 18C37.5 13 43.5 13 43 18Z",
  ],
  // The hiking boot with a crampon.
  mountaineering: [
    BOOT,
    "M17 12.5 23 10.5M26 21.5 31 18",
    "M4.8 20.5 25.5 14.5",
    "M4 32 5.5 44 12 36.5H22L25.5 45 31 36.5 35 44.5 39.5 36.5 46.5 41",
    "M4 32V36.5H42.5",
  ],
  // Three quickdraws, fanned out.
  rock_climbing: [
    "M30.8 8.4C30.2 5.5 31.3 3.7 33.8 3.2C36.2 2.7 38 3.8 38.6 6.7L38.9 12.8C38.9 15.4 34 16.4 33 14.1Z",
    "M36.4 15.4L39 27.6",
    "M37 37.8C37.7 40.7 39.4 41.8 41.9 41.3C44.3 40.8 45.5 39 44.9 36.1L42.4 29.4C41.4 27.1 36.5 28.1 36.6 30.7Z",
    "M20 8.7C20 5.7 21.5 4.2 24 4.2C26.5 4.2 28 5.7 28 8.7L27 14.7C26.5 17.2 21.5 17.2 21 14.7Z",
    "M24 16.7L24 29.2",
    "M20 38.7C20 41.7 21.5 43.2 24 43.2C26.5 43.2 28 41.7 28 38.7L27 31.7C26.5 29.2 21.5 29.2 21 31.7Z",
    "M9.4 6.7C10 3.8 11.8 2.7 14.2 3.2C16.7 3.7 17.8 5.5 17.2 8.4L15 14.1C14 16.4 9.1 15.4 9.1 12.8Z",
    "M11.6 15.4L9 27.6",
    "M3.1 36.1C2.5 39 3.7 40.8 6.1 41.3C8.6 41.8 10.3 40.7 11 37.8L11.4 30.7C11.5 28.1 6.6 27.1 5.6 29.4Z",
  ],
  // A pair of ice tools, back to back.
  ice_climbing: [
    "M10.5 4.5C12 1.8 16.5 1.5 18 5C18.7 7 17.5 9.5 15.5 9.8",
    "M17.2 8.5C20.5 14 22 20 21 26C20.3 30 18.8 33.5 17.3 37L19 40.5L14.5 45.5C12.5 46 11 44.5 10.8 42",
    "M17.3 37L13.5 35",
    "M10.5 4.5L1.5 14L15.5 9.8",
    "M5.5 12.8L6.5 15.5M10 11.5L11 14.2",
    "M37.5 4.5C36 1.8 31.5 1.5 30 5C29.3 7 30.5 9.5 32.5 9.8",
    "M30.8 8.5C27.5 14 26 20 27 26C27.7 30 29.2 33.5 30.7 37L29 40.5L33.5 45.5C35.5 46 37 44.5 37.2 42",
    "M30.7 37L34.5 35",
    "M37.5 4.5L46.5 14L32.5 9.8",
    "M42.5 12.8L41.5 15.5M38 11.5L37 14.2",
  ],
  // A mountain bike with a sloping frame.
  mountain_biking: [
    "M1.5 32a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0ZM29.5 32a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0Z",
    "M10 32 21.5 33.5 33.5 17",
    "M10 32 18 21.5 32.8 14",
    "M21.5 33.5 16.3 15M12.3 15h8",
    "M38 32 31.8 10H28.5M31.8 10l3.5-1",
  ],
};

/**
 * A tour's type as an icon of its gear, a line icon like the others on the page; on a finer grid (48 instead of 24),
 * as it has more detail and is shown larger. With `label` it is an image, else decoration beside its name.
 */
export function ActivityIcon({
  activity,
  label,
  className,
}: {
  activity: TourActivity;
  label?: string;
  className: string;
}) {
  return (
    <svg
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      viewBox="0 0 48 48"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {label && <title>{label}</title>}
      {PATHS[activity].map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  );
}
