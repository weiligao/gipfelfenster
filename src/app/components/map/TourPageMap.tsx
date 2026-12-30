"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { tourPagePath, type TourSearch } from "@/lib/tour-search";
import type { StageKind } from "./colors";
import type { ShownTour } from "./RouteMap";
import { FIRST_PARTS, NONE_HIDDEN, StagePartsContext } from "./stage-parts";

type Shown = Omit<ShownTour, "stageParts" | "hiddenStages"> & Pick<TourSearch, "date" | "from">;

const ShowContext = createContext<(tour: Shown) => void>(() => {});

/** The map library is large and only runs in the browser, so the page doesn't wait for it. */
const RouteMap = dynamic(() => import("./RouteMap").then((module) => module.RouteMap), {
  ssr: false,
  loading: () => <div aria-busy="true" className="h-full bg-rock-100" />,
});

/** The map above the tour pages. It belongs to their layout, so it stays when one switches to a variant or a stage. */
export function TourPageMap({ messages, children }: { messages: Messages; children: ReactNode }) {
  const router = useRouter();
  const [shown, setShown] = useState<Shown | null>(null);
  const [parts, setParts] = useState({ of: 0, shown: FIRST_PARTS });
  // Stays when the tour changes: whoever wants a calm map wants it for the next one too.
  const [hiddenStages, setHiddenStages] = useState(NONE_HIDDEN);
  const id = shown?.id;
  // Another tour has other stages.
  const stageParts = parts.of === id ? parts.shown : FIRST_PARTS;
  const stagesShown = useMemo(
    () => ({
      shown: stageParts,
      choose: (kind: StageKind, part: number) => {
        if (id !== undefined) {
          setParts({ of: id, shown: { ...stageParts, [kind]: part } });
          // One chooses them to see them.
          setHiddenStages((before) => ({ ...before, [kind]: false }));
        }
      },
    }),
    [id, stageParts],
  );
  const show = (id: number) => {
    if (shown) {
      if (shown.routeIds.includes(id)) {
        // At once, without waiting for its page. A stage waits: only its page knows its variants.
        setShown({ ...shown, id, notices: "" });
      }
      router.push(localePath(messages.locale, tourPagePath(id, shown)), { scroll: false });
    }
  };
  return (
    <ShowContext value={useCallback((tour: Shown) => setShown(tour), [])}>
      <div className="relative h-[45svh] min-h-72 overflow-hidden rounded-lg border border-rock-200 bg-rock-100">
        <noscript>
          <p className="p-4 text-sm text-rock-700">{messages.tourPage.mapNeedsJavaScript}</p>
        </noscript>
        {shown && (
          <RouteMap
            tour={{ ...shown, stageParts, hiddenStages }}
            onChoose={show}
            onHideStages={(kind, isHidden) => setHiddenStages({ ...hiddenStages, [kind]: isHidden })}
            messages={messages}
          />
        )}
      </div>
      <StagePartsContext value={stagesShown}>{children}</StagePartsContext>
    </ShowContext>
  );
}

const idsOf = (key: string) => key.split(",").filter(Boolean).map(Number);

/** Tells the map which tour the page shows. */
export function ShowOnMap({ id, activity, routeIds, stages, notices, forecast, bulletin, date, from }: Shown) {
  const show = use(ShowContext);
  const routes = routeIds.join();
  const previous = stages.previous.join();
  const next = stages.next.join();
  useEffect(() => {
    show({
      id,
      activity,
      routeIds: idsOf(routes),
      stages: { previous: idsOf(previous), next: idsOf(next) },
      notices,
      forecast,
      bulletin,
      date,
      from,
    });
  }, [show, id, activity, routes, previous, next, notices, forecast, bulletin, date, from]);
  return null;
}
