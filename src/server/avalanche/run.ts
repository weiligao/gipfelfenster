import "server-only";
import type { AvalancheDay } from "@/lib/avalanche/bulletin";
import { regionAt } from "@/lib/avalanche/regions";
import { parseBulletin } from "@/lib/sources/slf/caaml";
import { nextDay } from "@/lib/tour-search";
import type { WithDb } from "@/server/db/client";
import type { SlfClient } from "@/server/sources/slf/client";
import { weatherNodes } from "@/server/weather/store";
import { saveAvalancheDays, type AvalancheDayRecord } from "./store";

/**
 * The avalanche run (see docs/ARCHITECTURE.md, "Avalanche danger"), after each of SLF's
 * issues: the bulletin for today and tomorrow, with every weather point's
 * warning region, stored under a new version.
 */

export interface AvalancheOptions {
  withDb: WithDb;
  client: SlfClient;
  /** Today in Switzerland, YYYY-MM-DD. */
  today: string;
  now?: () => Date;
  log?: (line: string) => void;
}

export interface AvalancheResult {
  version: number;
  days: { day: string; publishedAt: string; regions: number }[];
  nodes: number;
  /** Weather points in no warning region (outside Switzerland). */
  outside: number;
}

/**
 * 11:00 UTC on `day`: noon in Swiss winter time, 13:00 in summer time, inside both the evening
 * issue's and the morning update's validity (until 17:00), so the bulletin valid then covers the
 * tour's day.
 */
const middayUtc = (day: string) => `${day}T11:00:00Z`;

export async function runAvalanche({
  withDb,
  client,
  today,
  now = () => new Date(),
  log = () => {},
}: AvalancheOptions): Promise<AvalancheResult> {
  const nodes = await withDb(weatherNodes);
  const records: AvalancheDayRecord[] = [];
  let outside = 0;
  for (const day of [today, nextDay(today)]) {
    const activeAt = middayUtc(day);
    const bulletin = parseBulletin(await client.bulletin(activeAt));
    // Tomorrow is covered by the evening issue's forecast for the day after until the next evening
    // issue replaces it. Should SLF have none, it answers with the regions only: the day is skipped.
    const { publishedAt, validTime } = bulletin;
    const at = Date.parse(activeAt);
    if (
      publishedAt === null ||
      validTime === null ||
      at < Date.parse(validTime.startTime) ||
      at >= Date.parse(validTime.endTime)
    ) {
      log(`No bulletin for ${day} yet`);
      continue;
    }
    const nodeRegions: AvalancheDay["nodeRegions"] = {};
    outside = 0;
    for (const node of nodes) {
      const region = regionAt({ lon: node.lon, lat: node.lat }, bulletin.shapes);
      if (region === null) {
        outside += 1;
      } else {
        nodeRegions[String(node.id)] = region;
      }
    }
    const data: AvalancheDay = {
      publishedAt,
      regions: bulletin.regions,
      texts: bulletin.texts,
      nodeRegions,
    };
    records.push({ day, data });
    log(`${day}: bulletin of ${publishedAt}, ${Object.keys(bulletin.regions).length} regions rated`);
  }
  if (records.length === 0) {
    throw new Error(`SLF has no bulletin for ${today}; nothing stored.`);
  }
  const version = await withDb((db) => saveAvalancheDays(db, records, now()));
  return {
    version,
    days: records.map(({ day, data }) => ({
      day,
      publishedAt: data.publishedAt,
      regions: Object.keys(data.regions).length,
    })),
    nodes: nodes.length,
    outside,
  };
}
