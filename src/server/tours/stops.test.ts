import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { lv95ToLonLat } from "@/lib/geo";
import type { Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { assignStops } from "./store";

let client: PGlite;
let db: Db;
let place = 0;

/** `x` meters east of the place. */
const at = (x: number) => {
  const { lon, lat } = lv95ToLonLat([2_600_000 + x, 1_200_000]);
  return { x: lon, y: lat };
};

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
}, 60_000);

afterAll(async () => {
  await client.close();
});

beforeEach(async () => {
  await db.delete(schema.nodes);
  await db.delete(schema.stops);
  const [node] = await db
    .insert(schema.nodes)
    .values({
      kind: "access-point",
      source: "wanderland",
      name: "Start",
      externalId: "1",
      elevationM: 1000,
      position: at(0),
    })
    .returning({ id: schema.nodes.id });
  place = node?.id ?? 0;
});

/** The stop and the next ones chosen among stops with their straight-line distance, elevation and minutes on foot. */
async function chosen(stops: Record<string, [x: number, elevationM: number, minutes: number | null]>) {
  await db
    .insert(schema.stops)
    .values(Object.entries(stops).map(([id, [x, elevationM]]) => ({ id, name: id, elevationM, position: at(x) })));
  for (const [stopId, [distanceM, , minutes]] of Object.entries(stops)) {
    if (minutes !== null) {
      await db.insert(schema.stopWalks).values({ nodeId: place, stopId, distanceM, ascentM: 0, descentM: 0, minutes });
    }
  }
  await assignStops(db);
  const [node] = await db.select().from(schema.nodes).where(eq(schema.nodes.id, place));
  return [node?.stopId, ...(node?.nextStopIds ?? [])];
}

describe("assignStops", () => {
  it("takes the nearest stop, unless the walk to another one is more than 10 minutes shorter", async () => {
    expect(await chosen({ near: [300, 1000, 20], other: [800, 1000, 12] })).toEqual(["near", "other"]);
    await db.delete(schema.stops);
    expect(await chosen({ across: [300, 1000, 80], other: [900, 1000, 20] })).toEqual(["other"]);
  });

  it("goes by the straight line before the walks are computed", async () => {
    expect(await chosen({ near: [700, 1100, null], next: [900, 900, null] })).toEqual(["near", "next"]);
    await db.delete(schema.stops);
    expect(await chosen({ below: [700, 700, null] })).toEqual([null]);
  });

  it("counts a stop 45 minutes away on foot, however far below it is", async () => {
    expect(await chosen({ below: [1200, 700, 45] })).toEqual(["below"]);
    await db.delete(schema.stops);
    expect(await chosen({ below: [1200, 700, 46] })).toEqual([null]);
  });

  it("keeps the nearest stop up to two hours on foot, such as a cable car's below a hut", async () => {
    expect(await chosen({ station: [1758, 1000, 106] })).toEqual(["station"]);
    await db.delete(schema.stops);
    expect(await chosen({ across: [400, 1000, 121] })).toEqual([null]);
  });

  it("keeps the nearest stop where no path leads there, such as on a glacier", async () => {
    expect(await chosen({ glacier: [400, 1000, null], valley: [1500, 1000, 30] })).toEqual(["glacier"]);
    await db.delete(schema.stops);
    expect(await chosen({ unreachable: [900, 1500, null], valley: [1500, 1000, 30] })).toEqual(["valley"]);
  });

  it("tries the next stops by their walk", async () => {
    const stops = {
      near: [100, 1000, 2],
      slow: [600, 1000, 40],
      quick: [700, 1000, 15],
      across: [500, 1000, 60],
    } as const;
    expect(await chosen(Object.fromEntries(Object.entries(stops).map(([id, values]) => [id, [...values]])))).toEqual([
      "near",
      "quick",
      "slow",
    ]);
  });
});
