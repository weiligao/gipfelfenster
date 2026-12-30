import "server-only";
import { eq } from "drizzle-orm";
import { lonLatToLv95 } from "@/lib/geo";
import {
  hutChanges,
  hutPlace,
  type HutAbroad,
  type HutChanges,
  type HutsAbroad,
} from "@/lib/sources/openstreetmap/huts-abroad";
import type { NamedPlace } from "@/lib/tours/named-places";
import type { WithDb } from "@/server/db/client";
import type { Db } from "@/server/db/query";
import { hutsAbroad } from "@/server/db/schema";
import { readVersion, saveVersion } from "@/server/db/versioned";
import type { readElevations } from "@/server/sources/swissaltiregio/elevation";

/**
 * The huts abroad run (see docs/ARCHITECTURE.md, "Waypoints"), monthly before the tour imports, which read what it
 * stores: a server that is down then costs no import.
 */

export interface HutsAbroadResult extends HutChanges, Omit<HutsAbroad, "huts"> {
  version: number;
  huts: number;
}

export async function runHutsAbroad({
  withDb,
  fetchHuts,
  elevationsOf,
  now = () => new Date(),
}: {
  withDb: WithDb;
  fetchHuts: () => Promise<HutsAbroad>;
  elevationsOf: typeof readElevations;
  now?: () => Date;
}): Promise<HutsAbroadResult> {
  const { huts: found, ...leftOut } = await fetchHuts();
  const elevations = await elevationsOf(found.map(lonLatToLv95));
  const huts = found.map((hut, i): HutAbroad => {
    const elevationM = elevations[i];
    if (typeof elevationM !== "number") {
      throw new Error(`${hut.name} is outside swisstopo's elevation model`);
    }
    return { ...hut, elevationM: Math.round(elevationM) };
  });
  return withDb(async (db) => {
    const changes = hutChanges((await currentHuts(db)) ?? [], huts);
    const version = await saveVersion(
      db,
      { key: "huts_abroad", table: hutsAbroad, lastVersion: hutsAbroad.version, covered: {}, now: now() },
      async (tx, version) => {
        await tx.insert(hutsAbroad).values({ version, data: huts });
      },
    );
    return { version, huts: huts.length, ...leftOut, ...changes };
  });
}

/** Null before the first run. */
async function currentHuts(db: Db): Promise<HutAbroad[] | null> {
  const live = await readVersion(db, "huts_abroad");
  const rows = live
    ? await db.select({ data: hutsAbroad.data }).from(hutsAbroad).where(eq(hutsAbroad.version, live.version))
    : [];
  return rows[0]?.data ?? null;
}

/** The huts abroad as places on a tour, for the imports. Throws before the first run, as every tour would lose its own. */
export async function loadHutsAbroad(db: Db): Promise<NamedPlace[]> {
  const huts = await currentHuts(db);
  if (!huts) {
    throw new Error('No huts abroad yet: run the workflow "Data: huts abroad" first');
  }
  return huts.map(hutPlace);
}
