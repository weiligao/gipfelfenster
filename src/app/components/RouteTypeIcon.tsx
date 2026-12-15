import type { RouteType } from "@/lib/tours/tour";
import { ICON_SIZE } from "./WeatherIcons";

/** Round trip: arrows there and back. Traverse: one arrow, from one point to another. */
const ROUTE_TYPE_PATHS: Record<RouteType, string> = {
  "round-trip": "M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4",
  traverse: "M4 12h15m-5-5 5 5-5 5",
};

/** The route type as an icon. With `label`, it is named for screen readers and as a tooltip. */
export function RouteTypeIcon({ type, label }: { type: RouteType; label?: string }) {
  return (
    <svg
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`inline ${ICON_SIZE} shrink-0`}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {label && <title>{label}</title>}
      <path d={ROUTE_TYPE_PATHS[type]} />
    </svg>
  );
}
