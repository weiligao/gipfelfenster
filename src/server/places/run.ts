import "server-only";
import {
  CENTER_LINK_SOURCES,
  entryOf,
  HUT_LINK_SOURCES,
  keptLink,
  LIFT_LINK_SOURCES,
  type LinkSource,
  type PlaceLinks,
  stopKey,
  trailKey,
  type WebsiteEntry,
} from "@/lib/places/links";
import { SKI_CENTER_WEBSITES } from "@/lib/places/ski-centers";
import { liftWebsites, type LiftSources } from "@/lib/places/lifts";
import { hutWebsite } from "@/lib/sources/camptocamp/hut";
import type { WithDb } from "@/server/db/client";
import type { CamptocampClient } from "@/server/sources/camptocamp/client";
import { checkLinks, type CheckedLink, type CheckOptions } from "./check";
import { currentPlaceLinks, placeNodes, savePlaceLinks, untimedStopIds, type Place } from "./store";

/**
 * The links run (see docs/ARCHITECTURE.md, "Links to huts and lifts"), weekly: finds a website for each hut, inn and
 * lift station on a tour, and each lift stop near one that has no timetable data, takes those of
 * cross-country centers from a list by hand, opens each, and stores those that work under a new version. A place without a working link from
 * one source gets the next one's.
 */

export interface LinksOptions {
  withDb: WithDb;
  osmHuts: () => Promise<WebsiteEntry[]>;
  camptocamp: Pick<CamptocampClient, "listHuts" | "getWaypoint">;
  sacHuts: () => WebsiteEntry[];
  lifts: () => Promise<LiftSources>;
  /** The local website of a cross-country trail, by the trail's number. */
  centers?: Readonly<Record<string, string>>;
  check?: CheckOptions;
  now?: () => Date;
  log?: (line: string) => void;
}

/** The places of one kind with a link, by source. */
export interface Linked {
  kind: "huts" | "lifts" | "centers";
  places: number;
  linked: Partial<Record<LinkSource, number>>;
}

export interface LinksResult {
  version: number;
  huts: Linked;
  lifts: Linked;
  centers: Linked;
  /** The links that didn't simply work, to look at. */
  problems: (CheckedLink & { source: LinkSource })[];
}

/** A node ID, a stop's `stopKey` or a trail's `trailKey`. */
type Key = number | string;

/** A source's website for each place that has one there; `left` are those still without a link. */
type Websites<P extends { id: Key }> = (left: readonly P[]) => Promise<Map<Key, string>> | Map<Key, string>;

/**
 * Lift companies change their address and forward the old one: all 15 that led to another site in December 2026 were
 * right. The many small sites of huts aren't checked for that, so theirs may be expired domains; nor are those of ski clubs.
 */
const SHOW_MOVED = { huts: false, lifts: true, centers: false };

/** When fewer of the links before are left, a source answered with only a part of its entries. */
const MIN_KEPT = 0.8;

export async function runLinks({
  withDb,
  osmHuts,
  camptocamp,
  sacHuts,
  lifts: liftSources,
  centers = SKI_CENTER_WEBSITES,
  check,
  now = () => new Date(),
  log = () => {},
}: LinksOptions): Promise<LinksResult> {
  const { huts, stations, untimed, before } = await withDb(async (db) => ({
    huts: await placeNodes(db, "hut"),
    stations: await placeNodes(db, "lift"),
    untimed: await untimedStopIds(db),
    before: await currentPlaceLinks(db),
  }));
  const links: PlaceLinks = {};
  const problems: LinksResult["problems"] = [];

  async function link<Source extends LinkSource, P extends { id: Key }>(
    kind: Linked["kind"],
    places: readonly P[],
    order: readonly Source[],
    websites: Record<Source, Websites<P>>,
  ): Promise<Linked> {
    const linked: Linked["linked"] = {};
    for (const source of order) {
      const left = places.filter(({ id }) => !links[id]);
      const isLeft = new Set(left.map(({ id }) => id));
      const found = [...(await websites[source](left))].filter(([id]) => isLeft.has(id));
      const checked = await checkLinks(
        found.map(([, url]) => url),
        check,
      );
      problems.push(...[...checked.values()].filter(({ state }) => state !== "works").map((c) => ({ ...c, source })));
      let count = 0;
      for (const [id, url] of found) {
        const result = checked.get(url);
        const kept =
          result &&
          keptLink({ url: result.url, source }, result.state, before[id], {
            showMoved: SHOW_MOVED[kind],
          });
        if (kept) {
          links[id] = kept;
          count++;
        }
      }
      linked[source] = count;
      log(`${source}: ${count} of ${found.length} ${kind} with a website there get its link`);
    }
    // Overpass leaves out everything inside a country, without an error, while its server rebuilds the outlines.
    const kept = places.filter(({ id }) => links[id]).length;
    const had = places.filter(({ id }) => before[id]).length;
    if (kept < had * MIN_KEPT) {
      throw new Error(`Only ${kept} ${kind} have a link, ${had} had one before`);
    }
    return { kind, places: places.length, linked };
  }

  const hutResult = await link("huts", huts, HUT_LINK_SOURCES, {
    openstreetmap: async (left) => entryUrls(left, await osmHuts()),
    camptocamp: (left) => camptocampUrls(left, camptocamp),
    sac: (left) => entryUrls(left, sacHuts()),
  });
  const sources = await liftSources();
  const lifts = [
    ...stations,
    ...sources.stops.flatMap(({ id, position }) => (untimed.has(id) ? [{ id: stopKey(id), position }] : [])),
  ];
  const ofLifts = liftWebsites<Key>(lifts, sources);
  const liftResult = await link("lifts", lifts, LIFT_LINK_SOURCES, {
    openstreetmap: () => ofLifts.openstreetmap,
    timetable: () => ofLifts.timetable,
    "by-hand": () => ofLifts["by-hand"],
  });
  const trails = new Map(Object.entries(centers).map(([number, url]) => [trailKey(number), url]));
  const centerResult = await link(
    "centers",
    [...trails.keys()].map((id) => ({ id })),
    CENTER_LINK_SOURCES,
    { centers: () => trails },
  );
  const version = await withDb((db) => savePlaceLinks(db, links, now()));
  return { version, huts: hutResult, lifts: liftResult, centers: centerResult, problems };
}

function entryUrls(huts: readonly Place[], entries: readonly WebsiteEntry[]): Map<number, string> {
  return new Map(
    huts.flatMap((hut): [number, string][] => {
      const entry = entryOf(hut, entries);
      return entry ? [[hut.id, entry.url]] : [];
    }),
  );
}

/** One request for each hut: the listing doesn't have the websites. */
async function camptocampUrls(
  huts: readonly Place[],
  client: LinksOptions["camptocamp"],
): Promise<Map<number, string>> {
  const listed = await client.listHuts();
  const ids = new Map(huts.map((hut) => [hut.id, hut.camptocampId ?? entryOf(hut, listed)?.id]));
  const websites = new Map<string, string | null>();
  for (const id of new Set(ids.values())) {
    const record = id === undefined ? null : await client.getWaypoint(id);
    if (id !== undefined && record) {
      websites.set(id, hutWebsite(record));
    }
  }
  return new Map(
    [...ids].flatMap(([hut, id]): [number, string][] => {
      const url = id === undefined ? null : websites.get(id);
      return url ? [[hut, url]] : [];
    }),
  );
}
