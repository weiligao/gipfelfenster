import { formatNumber } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { Sourced } from "@/lib/sourced";
import { surfaceParts, type Surface as Ground, type SurfaceKm } from "@/lib/tours/surface";

const FILL: Record<Ground, string> = {
  paved: "bg-paved",
  unpaved: "bg-unpaved",
  singleTrail: "bg-single-trail",
  unknown: "bg-rock-300",
};

/** On a tour's page: how much of the way is on which surface, as a bar and in words. */
export function Surface({ surface, messages }: { surface: Sourced<SurfaceKm>; messages: Messages }) {
  const text = messages.surface;
  const parts = surfaceParts(surface.value);
  return (
    <div>
      {/* The list below says the same. */}
      <div aria-hidden="true" className="flex h-3 max-w-md gap-0.5 overflow-hidden rounded-full">
        {parts.map((part) => (
          <span key={part.surface} className={`min-w-1 ${FILL[part.surface]}`} style={{ flex: `${part.km} 1 0` }} />
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-rock-800 tabular-nums">
        {parts.map(({ surface: ground, km, share }) => (
          <li key={ground} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`size-2.5 rounded-sm ${FILL[ground]}`} />
            <span>
              {text.names[ground]}{" "}
              {fill(text.share, { percent: share < 0.005 ? "<1" : String(Math.round(share * 100)) })}{" "}
              <span className="text-rock-500">({formatNumber(km, messages.intlLocale)} km)</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-rock-500">{text.calculated}</p>
    </div>
  );
}
