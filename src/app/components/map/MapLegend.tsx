import type { Messages } from "@/lib/i18n";
import type { RouteMark, Stages } from "./colors";

/** As `styleFor` draws the lines, whose colors tell the routes apart, not their kinds. */
const LINES: Record<RouteMark["kind"], React.SVGProps<SVGLineElement>> = {
  variant: { strokeWidth: 3 },
  previous: { strokeWidth: 4, strokeLinecap: "round", strokeDasharray: "0 7" },
  next: { strokeWidth: 3, strokeDasharray: "8 5" },
};

/** What the lines' styles mean, on the map of a tour with stages. */
export function MapLegend({
  hasVariants,
  stages,
  messages,
}: {
  hasVariants: boolean;
  stages: Stages<ReadonlyMap<number, RouteMark>>;
  messages: Messages;
}) {
  const { moreRoutes, previousStages, nextStages } = messages.tour.sections;
  if (stages.previous.size + stages.next.size === 0) {
    return null;
  }
  const entries = [
    { kind: "variant" as const, name: moreRoutes, isShown: hasVariants },
    { kind: "previous" as const, name: previousStages, isShown: stages.previous.size > 0 },
    { kind: "next" as const, name: nextStages, isShown: stages.next.size > 0 },
  ];
  return (
    <ul className="rounded bg-surface/90 px-2 py-1 text-xs text-rock-800 shadow">
      {entries
        .filter(({ isShown }) => isShown)
        .map(({ kind, name }) => (
          <li key={kind} className="flex items-center gap-2">
            <svg aria-hidden="true" width="34" height="6" stroke="currentColor">
              <line x1="3" x2="31" y1="3" y2="3" {...LINES[kind]} />
            </svg>
            {name}
          </li>
        ))}
    </ul>
  );
}
