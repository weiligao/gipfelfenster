"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MapLibre } from "maplibre-gl";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { fill, type Messages } from "@/lib/i18n";
import { apiPath, localePath } from "@/lib/i18n/locale";
import { noticeShapes } from "@/lib/notices/shapes";
import { parseTourQuery, tourSearchQuery, type TourSearch } from "@/lib/tour-search";
import { boundsOf, clusterMarkers, type Cluster } from "@/lib/tours/clusters";
import type { TourMarker, TourWithRoutes } from "@/lib/tours/summary";
import type { ShownForecast } from "@/lib/weather/maps";
import { ExternalLink } from "../ExternalLink";
import { useUpcomingQuery } from "../SearchShell";
import { StarIcon } from "../FavoriteButton";
import { useMarks } from "../useMarks";
import { MissingIcon, RatingIcon } from "../WeatherIcons";
import { MapPin } from "./MapPin";
import { MapLayers } from "./MapLayers";
import { RouteLabels } from "./RouteLabels";
import { PlaceCard, TourCard } from "./TourCard";
import { useJson } from "../useJson";
import { useLinesInView, type MapView } from "./useLinesInView";
import { MAX_ZOOM, useMapLibre } from "./useMapLibre";
import { useRoutesOnMap } from "./useRoutesOnMap";
import { worse } from "./worse";
import { noTours } from "../tour-texts";

/**
 * The matching tours on swisstopo's national map: one marker per tour at its highest waypoint,
 * close ones grouped. Choosing a tour draws its route, with its variants as thinner lines in other colors to
 * switch to, each with a number, and opens a card. Zoomed in, the other tours have thin lines to choose them by.
 * The list has the same tours, for whoever can't use the map.
 */

/** Markers closer than this are grouped, so each can be hit with a finger. */
const GROUP_PX = 44;

/** A tour found by name that the filters leave out: paler, and square with a dashed edge. */
const LEFT_OUT_PIN = "rounded-sm border-2 border-dashed border-rock-500 bg-rock-100 text-rock-700";

/** The search for the map's tours: the one just applied, so they load while the server still renders the page. */
function useMapSearch(search: TourSearch): TourSearch {
  const query = useUpcomingQuery();
  const upcoming = useMemo(() => (query === null ? null : parseTourQuery(query)), [query]);
  return upcoming?.view === "map" ? upcoming : search;
}

/** The whole zoom level and the box in view, a little wider than the map; new after every move. */
function useView(map: MapLibre | null) {
  const [view, setView] = useState<MapView | null>(null);
  useEffect(() => {
    if (!map) {
      return undefined;
    }
    const read = () => {
      const bounds = map.getBounds();
      const [lon, lat] = [(bounds.getEast() - bounds.getWest()) / 10, (bounds.getNorth() - bounds.getSouth()) / 10];
      setView({
        zoom: Math.floor(map.getZoom()),
        box: [bounds.getWest() - lon, bounds.getSouth() - lat, bounds.getEast() + lon, bounds.getNorth() + lat],
      });
    };
    read();
    map.on("moveend", read);
    return () => {
      map.off("moveend", read);
    };
  }, [map]);
  return view;
}

/** On the marker of a favorite, or of a group with one. */
function FavoriteBadge() {
  return (
    <span className="absolute -top-1.5 -right-1.5 rounded-full bg-surface p-px text-glacier-600 shadow">
      <StarIcon isFilled className="size-3.5" />
    </span>
  );
}

export function TourMap({
  search: rendered,
  withTravel,
  withWeather,
  forecast,
  bulletin,
  messages,
}: {
  search: TourSearch;
  withTravel: boolean;
  withWeather: boolean;
  /** The day's forecast, for the weather layers; null without one. */
  forecast: ShownForecast | null;
  /** The day's avalanche bulletin; null without one. */
  bulletin: ShownForecast | null;
  messages: Messages;
}) {
  const text = messages.map;
  const container = useRef<HTMLDivElement>(null);
  const search = useMapSearch(rendered);
  const loaded = useMapLibre(container, search.activity, text.title, messages);
  const map = loaded === "failed" ? null : loaded;
  const view = useView(map);
  const marked = useMarks();
  // From the URL itself: choosing a tour changes it without the server, whose `search` keeps the one before.
  const linkedTour = parseTourQuery(useSearchParams().toString()).tour;
  // With the tour the page was opened with, as the filters may leave it out, until its card is closed. Not with
  // the one chosen since: switching between variants would load every marker again.
  const markersTour = linkedTour === null ? null : search.tour;
  const url = apiPath(
    messages.locale,
    `/api/tours/map${tourSearchQuery({ ...search, view: "map", tour: markersTour })}`,
  );
  const answer = useJson<{ tours: TourMarker[] }>(url);
  const failed = answer?.url === url && answer.data === null;
  /** The tours chosen: one opens its card, several at one place a list of them. */
  const [chosen, setChosen] = useState<number[]>(linkedTour === null ? [] : [linkedTour]);
  // One just hidden stays while its card is open.
  const markers = useMemo(
    () => answer?.data?.tours.filter(({ id, fits }) => !fits || marked.get(id) !== "hidden" || chosen.includes(id)),
    [answer, marked, chosen],
  );
  /** The variant switched to, until the URL names it. */
  const [switching, setSwitching] = useState<number | null>(null);
  // Also after Back, or a link to another tour.
  const [linked, setLinked] = useState(linkedTour);
  if (linked !== linkedTour) {
    setLinked(linkedTour);
    setSwitching(null);
    // Once the URL names none, only that one closes: another one may have been chosen instead.
    setChosen(linkedTour === null ? chosen.filter((id) => id !== linked) : [linkedTour]);
  }
  /** Chooses these tours; the URL keeps its tour only while it is one of them. */
  const pick = (ids: number[]) => {
    setChosen(ids);
    setSwitching(null);
    if (linkedTour !== null && !ids.includes(linkedTour)) {
      window.history.replaceState(
        null,
        "",
        localePath(messages.locale, `/${tourSearchQuery({ ...search, tour: null })}`),
      );
    }
  };

  const clusters = useMemo(
    () => (markers && view ? clusterMarkers(markers, view.zoom, GROUP_PX) : []),
    [markers, view],
  );
  // A tour the changed filters no longer find is no longer chosen, unless the URL names it.
  const open = (markers ?? []).filter((marker) => chosen.includes(marker.id));
  const [only] = chosen;
  const named = chosen.length === 1 && (only === linkedTour || only === switching) ? only : undefined;
  const chosenId = named ?? (open.length === 1 ? open[0]?.id : undefined);
  const tourUrl =
    chosenId === undefined
      ? null
      : apiPath(messages.locale, `/api/tours/${chosenId}${tourSearchQuery({ ...search, view: "list", tour: null })}`);
  const tourAnswer = useJson<TourWithRoutes>(tourUrl);
  // The last tour loaded: while the next one loads, its variants tell whether that is one of them.
  const last = tourAnswer?.data ?? null;
  const target = last ? [{ id: last.id, title: last.title }, ...last.moreRoutes] : [];
  const selectedId = chosenId ?? null;
  // Its title is known from the map, or from the tour itself or one of its variants if the filters leave it out.
  const selected: Pick<TourMarker, "id" | "title"> | undefined = [...open, ...target].find(({ id }) => id === chosenId);
  const own = selectedId === null ? [] : [selectedId];
  const routeIds = last?.group.some((id) => id === selectedId) ? last.group : own;
  const tourFailed = tourAnswer?.url === tourUrl && tourAnswer.data === null;

  /** Switches to a variant of the tour chosen; the URL names it, as the filters may leave it out. The page stays the same, so the server isn't asked. */
  const showVariant = (id: number) => {
    setChosen([id]);
    setSwitching(id);
    window.history.pushState(null, "", localePath(messages.locale, `/${tourSearchQuery({ ...search, tour: id })}`));
  };
  const { geometry, marks, places, isOpening } = useRoutesOnMap(map, selectedId, routeIds, {
    hasCard: true,
    areVariantsKnown: tourAnswer?.url === tourUrl,
    notices: last?.id === selectedId ? noticeShapes(last) : "",
    onVariant: showVariant,
  });
  const shownIds = useMemo(() => new Set(markers?.map(({ id }) => id)), [markers]);
  useLinesInView(map, view, { activity: search.activity, shownIds, drawnIds: [...marks.keys()], onChoose: pick });

  let routeNote: string | null = null;
  if (geometry === null) {
    routeNote = text.routeError;
  } else if (geometry?.value.line === null) {
    routeNote = fill(text.noLine, { source: geometry.source.name });
  }

  const close = () => {
    pick([]);
    // Its button on the map may be gone or grouped by now.
    map?.getCanvas().focus({ preventScroll: true });
  };
  const choose = (cluster: Cluster<TourMarker>) => {
    if (!map) {
      return;
    }
    const box = boundsOf(cluster.markers.map((marker) => marker.position));
    const apart = box[0] !== box[2] || box[1] !== box[3];
    if (cluster.markers.length > 1 && apart && map.getZoom() < MAX_ZOOM) {
      // The button goes away with the zoom: keep the focus on the map.
      map.getCanvas().focus({ preventScroll: true });
      map.fitBounds(box, { padding: 80, maxZoom: MAX_ZOOM });
      return;
    }
    pick(cluster.markers.map((marker) => marker.id));
  };

  if (loaded === "failed") {
    return (
      <p role="alert" className="px-4 py-12 text-center text-sm text-rock-700">
        {text.unsupported}
      </p>
    );
  }
  const inView = ({ position: { lon, lat } }: Cluster<TourMarker>) =>
    view !== null && lon >= view.box[0] && lat >= view.box[1] && lon <= view.box[2] && lat <= view.box[3];
  return (
    <div className="relative h-[70svh] min-h-96 overflow-hidden rounded-b-lg bg-rock-100">
      {/* Not by a class: MapLibre adds its own to this element. */}
      <div ref={container} className="h-full w-full" style={{ visibility: isOpening ? "hidden" : undefined }} />
      {map &&
        clusters.filter(inView).map((cluster) => {
          const [first] = cluster.markers;
          const count = cluster.markers.length;
          const isFavorite = cluster.markers.some(({ id }) => marked.get(id) === "favorites");
          if (count > 1) {
            return (
              <MapPin
                key={first.id}
                map={map}
                position={cluster.position}
                label={`${fill(text.group, { count })}${isFavorite ? `, ${text.withFavorite}` : ""}`}
                onClick={() => choose(cluster)}
                className={`relative h-9 min-w-9 px-1.5 text-sm font-semibold tabular-nums ${
                  cluster.markers.some(({ fits }) => fits)
                    ? "rounded-full border-2 border-white bg-[#1e5a84] text-white"
                    : LEFT_OUT_PIN
                }`}
              >
                {count}
                {isFavorite && <FavoriteBadge />}
              </MapPin>
            );
          }
          const rating = worse(first);
          const label = fill(first.fits ? text.marker : text.markerLeftOut, {
            title: first.title,
            rating: rating ? messages.tour.ratings[rating] : text.unrated,
          });
          return (
            <MapPin
              key={first.id}
              map={map}
              position={first.position}
              label={isFavorite ? `${label}, ${messages.favorites.label}` : label}
              onClick={() => choose(cluster)}
              className={`relative h-8 w-8 ${first.fits ? "rounded-full bg-surface" : LEFT_OUT_PIN} ${first.id === selectedId ? "ring-3 ring-[#1e5a84]" : ""}`}
            >
              {rating ? <RatingIcon rating={rating} /> : <MissingIcon label={text.unrated} />}
              {isFavorite && <FavoriteBadge />}
            </MapPin>
          );
        })}
      {map && (
        <RouteLabels
          map={map}
          selectedId={selectedId}
          route={geometry?.value}
          marks={marks}
          places={places}
          onVariant={showVariant}
          messages={messages}
        />
      )}
      {map && (
        <MapLayers map={map} activity={search.activity} forecast={forecast} bulletin={bulletin} messages={messages} />
      )}
      <p className="absolute top-2 left-2 rounded bg-surface/90 px-1.5 py-0.5 text-xs text-rock-700">
        <ExternalLink href={`https://www.swisstopo.admin.ch/${messages.locale}`} messages={messages}>
          © swisstopo
        </ExternalLink>
      </p>
      {failed && (
        <p
          role="alert"
          className="absolute inset-x-12 top-12 rounded-md bg-surface p-3 text-center text-sm text-rock-800 shadow"
        >
          {text.loadError}
        </p>
      )}
      {!failed && markers?.length === 0 && (
        <p className="absolute inset-x-12 top-12 rounded-md bg-surface p-3 text-center text-sm text-rock-800 shadow">
          {noTours(search, messages)}
        </p>
      )}
      <p role="status" className="sr-only">
        {markers ? fill(text.shown, { count: markers.length }) : ""}
      </p>
      {selected && (
        <TourCard
          key={selected.id}
          title={selected.title}
          tour={last?.id === selected.id ? last : null}
          failed={tourFailed}
          search={search}
          routeNote={routeNote}
          withTravel={withTravel}
          withWeather={withWeather}
          marks={marks}
          onVariant={showVariant}
          onClose={close}
          messages={messages}
        />
      )}
      {open.length > 1 && (
        <PlaceCard markers={open} onChoose={(id) => pick([id])} onClose={close} messages={messages} />
      )}
    </div>
  );
}
