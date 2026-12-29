import type { Variant } from "@/lib/tours/summary";
import { RoutesTable, type TableContext } from "./RoutesTable";

/** As many as a tour has variants beside it at most. */
const SHOWN_FIRST = 6;

/** The previous or the next stages of a tour, like its variants but without numbers, as they aren't on the map. */
export function StagesTable({ id, stages, ...context }: { id: string; stages: readonly Variant[] } & TableContext) {
  return <RoutesTable id={id} rows={stages.map((route, i) => ({ route, isShown: i < SHOWN_FIRST }))} {...context} />;
}
