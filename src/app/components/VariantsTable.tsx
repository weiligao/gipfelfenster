import type { TourWithRoutes } from "@/lib/tours/summary";
import { routeMarks } from "./map/colors";
import { RoutesTable, type TableContext } from "./RoutesTable";

/** Of the variants that aren't on the map. */
const OFF_MAP = "#555555";

/** A tour's variants: those on the map by their number there, and all of them when one asks for them. */
export function VariantsTable({ tour, ...context }: { tour: TourWithRoutes } & TableContext) {
  // Their places in the whole group, with the tour itself, are their numbers.
  const place = new Map(tour.group.map((id, index) => [id, index]));
  const marks = routeMarks(tour.id, tour.group);
  const rows = tour.moreRoutes
    .map((route) => ({ route, index: place.get(route.id) ?? 0 }))
    .sort((a, b) => a.index - b.index)
    .map(({ route, index }) => {
      const mark = marks.get(route.id);
      return { route, mark: mark ?? { number: index + 1, color: OFF_MAP }, isShown: mark !== undefined };
    });
  return <RoutesTable id="variant" rows={rows} keepsPlace {...context} />;
}
