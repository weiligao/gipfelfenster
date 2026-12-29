import "server-only";
import {
  entryOf,
  keptLink,
  LINK_SOURCES,
  type LinkSource,
  type PlaceLinks,
  type WebsiteEntry,
} from "@/lib/places/links";
import { hutWebsite } from "@/lib/sources/camptocamp/hut";
import type { WithDb } from "@/server/db/client";
import type { CamptocampClient } from "@/server/sources/camptocamp/client";
import { checkLinks, type CheckedLink, type CheckOptions } from "./check";
import { currentPlaceLinks, hutNodes, savePlaceLinks, type Hut } from "./store";

/**
 * The links run (see docs/ARCHITECTURE.md, "Links to huts"), weekly: finds a website for each hut and inn on a tour,
 * opens it, and stores those that work under a new version. A hut without a working link from one source gets
 * the next one's.
 */

export interface LinksOptions {
  withDb: WithDb;
  osmHuts: () => Promise<WebsiteEntry[]>;
  camptocamp: Pick<CamptocampClient, "listHuts" | "getWaypoint">;
  sacHuts: () => WebsiteEntry[];
  check?: CheckOptions;
  now?: () => Date;
  log?: (line: string) => void;
}

export interface LinksResult {
  version: number;
  huts: number;
  /** Huts with a link, by source. */
  linked: Record<LinkSource, number>;
  /** The links that didn't simply work, to look at. */
  problems: (CheckedLink & { source: LinkSource })[];
}

/** When fewer of the links before are left, a source answered with only a part of its entries. */
const MIN_KEPT = 0.8;

export async function runLinks({
  withDb,
  osmHuts,
  camptocamp,
  sacHuts,
  check,
  now = () => new Date(),
  log = () => {},
}: LinksOptions): Promise<LinksResult> {
  const { huts, before } = await withDb(async (db) => ({
    huts: await hutNodes(db),
    before: await currentPlaceLinks(db),
  }));
  const links: PlaceLinks = {};
  const problems: LinksResult["problems"] = [];
  const linked: LinksResult["linked"] = { openstreetmap: 0, camptocamp: 0, sac: 0 };
  const websites = {
    openstreetmap: async (left: readonly Hut[]) => entryUrls(left, await osmHuts()),
    camptocamp: (left: readonly Hut[]) => camptocampUrls(left, camptocamp),
    sac: async (left: readonly Hut[]) => entryUrls(left, sacHuts()),
  };
  for (const source of LINK_SOURCES) {
    const found = await websites[source](huts.filter(({ id }) => !links[id]));
    const checked = await checkLinks(found.values(), check);
    problems.push(...[...checked.values()].filter(({ state }) => state !== "works").map((c) => ({ ...c, source })));
    for (const [id, url] of found) {
      const result = checked.get(url);
      const link = result && keptLink({ url: result.url, source }, result.state, before[id]);
      if (link) {
        links[id] = link;
        linked[source]++;
      }
    }
    log(`${source}: ${linked[source]} of ${found.size} huts with a website there get its link`);
  }
  // Overpass leaves out every inn, without an error, while its server rebuilds the countries' outlines.
  const kept = Object.keys(links).length;
  const had = huts.filter(({ id }) => before[id]).length;
  if (kept < had * MIN_KEPT) {
    throw new Error(`Only ${kept} huts have a link, ${had} had one before`);
  }
  const version = await withDb((db) => savePlaceLinks(db, links, now()));
  return { version, huts: huts.length, linked, problems };
}

function entryUrls(huts: readonly Hut[], entries: readonly WebsiteEntry[]): Map<number, string> {
  return new Map(
    huts.flatMap((hut): [number, string][] => {
      const entry = entryOf(hut, entries);
      return entry ? [[hut.id, entry.url]] : [];
    }),
  );
}

/** One request for each hut: the listing doesn't have the websites. */
async function camptocampUrls(huts: readonly Hut[], client: LinksOptions["camptocamp"]): Promise<Map<number, string>> {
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
