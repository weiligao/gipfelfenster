import type { TourActivity } from "@/lib/tours/tour";

// The gear of each type, never a person or a place, so the icons read as one set.
const PATHS: Record<TourActivity, readonly string[]> = {
  // A pair of skis between their poles.
  skitouring: [
    "M17 2.5C20 4.5 21.5 8 21.5 12 21.5 18 20.5 21 20.5 26S21.5 38 21.5 45.5H12.5C12.5 38 13.5 31 13.5 26S12.5 18 12.5 12C12.5 8 14 4.5 17 2.5Z",
    "M31 2.5C34 4.5 35.5 8 35.5 12 35.5 18 34.5 21 34.5 26S35.5 38 35.5 45.5H26.5C26.5 38 27.5 31 27.5 26S26.5 18 26.5 12C26.5 8 28 4.5 31 2.5Z",
    "M13.5 23h7M13.5 31h7M27.5 23h7M27.5 31h7",
    "M5 8v37.5M2 38.5h6M43 8v37.5M40 38.5h6",
    "M3.5 8h3M41.5 8h3",
  ],
  // A pair of snowshoes with their bindings.
  snowshoeing: [
    "M12.5 2.5c5.5 0 9 3.5 9 9 0 8-2 14-2.5 25-.3 5-2.5 9-6.5 9s-6.2-4-6.5-9C5.5 25.5 3.5 19.5 3.5 11.5c0-5.5 3.5-9 9-9Z",
    "M3.6999999999999993 14h17.6M5.5 30h14",
    "M9 14v9.5a3.5 3.5 0 0 0 7 0V14",
    "M12.5 36v3",
    "M35.5 2.5c5.5 0 9 3.5 9 9 0 8-2 14-2.5 25-.3 5-2.5 9-6.5 9s-6.2-4-6.5-9C28.5 25.5 26.5 19.5 26.5 11.5c0-5.5 3.5-9 9-9Z",
    "M26.7 14h17.6M28.5 30h14",
    "M32 14v9.5a3.5 3.5 0 0 0 7 0V14",
    "M35.5 36v3",
  ],
  // A hiking boot.
  hiking: [
    "M10.5 5H25.5C25.5 13 26 17 30 20S42.5 24 43 31V35H7.5C10 27 12 17 10.5 5Z",
    "M7.5 35v4a3 3 0 0 0 3 3H18l2-2.5h6l2 2.5H40a3 3 0 0 0 3-3V35",
    "M11 11H25.5M19 16.5h6.8M21 22l7.2-2.5",
    "M34.5 35C34.5 30.5 36.5 27.5 39.5 26",
  ],
  // A via ferrata set: two carabiners clipped to the steel cable.
  via_ferrata: [
    "M2 13C14 13 34 9 46 3",
    "M7 13a6 6 0 0 1 12 0V20a6 6 0 0 1-12 0ZM28 9a6 6 0 0 1 12 0V17a6 6 0 0 1-12 0Z",
    "M13 26 24 37 34 23",
    "M24 37v9",
  ],
  // A boot with a crampon.
  mountaineering: [
    "M12 3H26C26 10 26.5 14 30.5 17S42.5 20.5 43 27V31H9C11.5 24 13.5 14 12 3Z",
    "M5 31H45.5",
    "M9 31 11.5 42 16.5 31M20 31l3 11 5-11M32 31l3 11 5-11M43 31l3.5 7",
    "M12.5 9H26M20 14.5h6.5",
    "M10.5 24.5 17 21.5 21 31M34 31 36 19.5",
  ],
  // A quickdraw: two carabiners on a sling.
  rock_climbing: [
    "M28.8 5.8C32 2 36.2 1.6 40.1 4.8 43.9 8.1 44.3 12.3 41.1 16.1L35 20.2C32 22.2 29.8 21.7 27.5 19.8 25.2 17.9 24.3 15.8 25.8 12.5Z",
    "M6.9 31.9C3.7 35.7 4.1 39.9 7.9 43.2 11.8 46.4 16 46 19.2 42.2L22.2 35.5C23.7 32.2 22.8 30.1 20.5 28.2 18.2 26.3 16 25.8 13 27.8Z",
    "M25.2 17.9L18.2 26.3M29.8 21.7L22.8 30.1",
    "M35 20.2L37.7 10.7M22.2 35.5L13.3 39.8",
  ],
  // An ice tool with a toothed pick and a bent grip.
  ice_climbing: [
    "M29 3.5C19 2.5 9 6.5 3.5 16.5L8 14.5 9.5 16 12 13 14 14 17 11.5 27.5 11Z",
    "M29 3.5C34 4.5 38 8 39.5 13.5 41 19 40 24 38.5 29L34 44.5 27.5 42.5 32 28C33.5 23 34 19 33 16.5 32 13 30 11.5 27.5 11",
    "M38.5 29 32 28 27 26",
    "M27.5 42.5 23.5 41",
  ],
  // A mountain bike.
  mountain_biking: [
    "M1.6999999999999993 33a8.8 8.8 0 1 0 17.6 0a8.8 8.8 0 1 0-17.6 0ZM28.7 33a8.8 8.8 0 1 0 17.6 0a8.8 8.8 0 1 0-17.6 0Z",
    "M10.5 33 22.5 34 33.5 18.5 18.5 22Z",
    "M22.5 34 16.5 13.5M12 13.5h8.5",
    "M37.5 33 31.5 11M26.5 11.5h4.5L35.5 8.5",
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
