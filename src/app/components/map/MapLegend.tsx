import type { Messages } from "@/lib/i18n";
import type { RouteMark, StageKind, Stages } from "./colors";

/** As `styleFor` draws the lines, whose colors tell the routes apart, not their kinds. */
const LINES: Record<RouteMark["kind"], React.SVGProps<SVGLineElement>> = {
  variant: { strokeWidth: 3 },
  previous: { strokeWidth: 4, strokeLinecap: "round", strokeDasharray: "0 7" },
  next: { strokeWidth: 3, strokeDasharray: "8 5" },
};

function Entry({ kind, children }: { kind: RouteMark["kind"]; children: string }) {
  return (
    <>
      <svg aria-hidden="true" width="34" height="6" stroke="currentColor">
        <line x1="3" x2="31" y1="3" y2="3" {...LINES[kind]} />
      </svg>
      {children}
    </>
  );
}

/** What the lines' styles mean, on the map of a tour with stages, which it switches on and off. */
export function MapLegend({
  hasVariants,
  stages,
  hidden,
  onHide,
  messages,
}: {
  hasVariants: boolean;
  stages: Stages<ReadonlyMap<number, RouteMark>>;
  hidden: Stages<boolean>;
  onHide: (kind: StageKind, isHidden: boolean) => void;
  messages: Messages;
}) {
  const { moreRoutes, previousStages, nextStages } = messages.tour.sections;
  if (stages.previous.size + stages.next.size === 0) {
    return null;
  }
  const switches = [
    { kind: "previous" as const, name: previousStages },
    { kind: "next" as const, name: nextStages },
  ];
  return (
    <ul className="pointer-events-auto rounded bg-surface/90 px-2 py-1 text-xs text-rock-800 shadow">
      {hasVariants && (
        // As far in as the names beside a checkbox.
        <li className="flex min-h-6 items-center gap-2 pl-6">
          <Entry kind="variant">{moreRoutes}</Entry>
        </li>
      )}
      {switches
        .filter(({ kind }) => stages[kind].size > 0)
        .map(({ kind, name }) => (
          <li key={kind}>
            <label className="flex min-h-6 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={!hidden[kind]}
                onChange={(event) => onHide(kind, !event.target.checked)}
                className="size-4 accent-accent"
              />
              <Entry kind={kind}>{name}</Entry>
            </label>
          </li>
        ))}
    </ul>
  );
}
