import "server-only";
import { createHash } from "node:crypto";
import { lonLatToLv95 } from "@/lib/geo";
import { NetworkBuilder, type Line } from "@/lib/walks/network";
import type { WithDb } from "@/server/db/client";
import { placesWithStops, replaceWalks, storedInputs, type StopWalk } from "./store";

/** Raise when `network.ts` or `ways.ts` give other walks for the same places. */
const WALK_ALGORITHM = 1;

export interface WalksOptions {
  withDb: WithDb;
  /** Every road and path one can walk along; read only if something changed. */
  readWays: () => AsyncIterable<Line>;
  /** Which edition of them. */
  edition: string;
  minJunctions?: number;
  now?: () => Date;
}

export interface WalksResult {
  /** Starts and ends with stops around them, and those of them with a walk to one. */
  places: number;
  reached: number;
  walks: number;
}

/**
 * Computes the walks between the tours' starts and ends and the stops around them (docs/ARCHITECTURE.md, "Travel
 * times"), all of them anew; null if no place, stop or edition changed since the last run.
 */
export async function runWalks({
  withDb,
  readWays,
  edition,
  minJunctions,
  now = () => new Date(),
}: WalksOptions): Promise<WalksResult | null> {
  const { places, inputs, isCurrent } = await withDb(async (db) => {
    const places = await placesWithStops(db);
    const inputs = createHash("sha256")
      .update(JSON.stringify([WALK_ALGORITHM, edition, places]))
      .digest("hex");
    return { places, inputs, isCurrent: inputs === (await storedInputs(db)) };
  });
  if (isCurrent) {
    return null;
  }
  const stops = [...new Map(places.flatMap((place) => place.stops.map((stop) => [stop.id, stop]))).values()];
  const stopNumber = new Map(stops.map(({ id }, number) => [id, number]));
  const network = new NetworkBuilder(places.map(lonLatToLv95), stops.map(lonLatToLv95), minJunctions);
  let ways = 0;
  for await (const way of readWays()) {
    network.add(way);
    ways++;
  }
  if (ways === 0) {
    throw new Error("swissTLM3D has no paths");
  }
  const built = network.build();
  const walks: StopWalk[] = [];
  let reached = 0;
  for (const [number, place] of places.entries()) {
    const found = built.walks(
      number,
      place.stops.map(({ id }) => stopNumber.get(id) ?? -1),
    );
    reached += found.size > 0 ? 1 : 0;
    for (const [stop, walk] of found) {
      walks.push({ nodeId: place.id, stopId: stops[stop]?.id ?? "", ...walk });
    }
  }
  await withDb((db) => replaceWalks(db, walks, inputs, now()));
  return { places: places.length, reached, walks: walks.length };
}
