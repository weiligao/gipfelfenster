"use client";

import { use } from "react";
import type { TourWithRoutes, Variant } from "@/lib/tours/summary";
import { partsOf } from "@/lib/tours/variant-group";
import { OFF_MAP, stageMarks, type StageKind, type Stages } from "./map/colors";
import { StagePartsContext } from "./map/stage-parts";
import { RoutesTable, type TableContext } from "./RoutesTable";

/**
 * The previous or the next stages of a tour, like its variants: those on the map by their number there, and all of them
 * when one asks for them. With more than fit on the map, one chooses which part it shows.
 */
export function StagesTable({
  tour,
  stages,
  kind,
  ...context
}: { tour: Pick<TourWithRoutes, "id" | "group">; stages: Stages<readonly Variant[]>; kind: StageKind } & TableContext) {
  const { messages } = context;
  const { shown, choose } = use(StagePartsContext);
  const ids = { previous: stages.previous.map(({ id }) => id), next: stages.next.map(({ id }) => id) };
  const marks = stageMarks(tour.id, tour.group, ids, shown)[kind];
  const rows = stages[kind].map((route, i) => {
    const mark = marks.get(route.id);
    return { route, mark: mark ?? { number: i + 1, color: OFF_MAP, kind }, isShown: mark !== undefined };
  });
  const parts = partsOf(ids[kind]);
  const { onMap, sections } = messages.tour;
  return (
    <>
      <RoutesTable id={kind} rows={rows} {...context} />
      {parts.length > 1 && (
        <div
          role="group"
          aria-label={`${sections[`${kind}Stages`]}: ${onMap}`}
          className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-rock-700"
        >
          {onMap}
          {parts.map((part, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={i === shown[kind]}
              onClick={() => choose(kind, i)}
              className="min-h-8 cursor-pointer rounded-full border border-rock-200 bg-surface px-2.5 text-xs font-medium tabular-nums hover:border-rock-300 hover:bg-rock-50 aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-white"
            >
              {[...new Set([part[0]?.number, part.at(-1)?.number])].join("–")}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
