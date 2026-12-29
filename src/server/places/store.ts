import "server-only";
import { eq, sql } from "drizzle-orm";
import type { NamedPosition, PlaceLinks } from "@/lib/places/links";
import { queryRows, type Db } from "@/server/db/query";
import { placeLinks } from "@/server/db/schema";
import { readVersion, saveVersion, type VersionMeta } from "@/server/db/versioned";

/** What `meta.links` holds: the version of `place_links` in use. */
export type LinksMeta = VersionMeta;

/** A hut, inn or lift station on a tour. */
export interface Place extends NamedPosition {
  id: number;
  /** Its ID at Camptocamp, where the place is Camptocamp's own: swisstopo names none there. */
  camptocampId: string | null;
}

export async function placeNodes(db: Db, kind: "hut" | "lift"): Promise<Place[]> {
  const rows = await queryRows<{ id: number; name: string; lon: number; lat: number; camptocampId: string | null }>(
    db,
    sql`SELECT id, name, ST_X(position) AS lon, ST_Y(position) AS lat,
          CASE WHEN source = 'camptocamp' AND external_id ~ '^[0-9]+$' THEN external_id END AS "camptocampId"
        FROM nodes
        WHERE kind = ${kind} OR (kind = 'access-point' AND place_kind = ${kind})
        ORDER BY id`,
  );
  return rows.map(({ lon, lat, ...place }) => ({ ...place, position: { lon, lat } }));
}

/** The stops near a tour's start or end that the timetable data lacks. */
export async function untimedStopIds(db: Db): Promise<Set<string>> {
  const rows = await queryRows<{ id: string }>(
    db,
    sql`SELECT DISTINCT untimed_stop_id AS id FROM nodes WHERE untimed_stop_id IS NOT NULL`,
  );
  return new Set(rows.map(({ id }) => id));
}

export async function savePlaceLinks(db: Db, data: PlaceLinks, now: Date): Promise<number> {
  return saveVersion(
    db,
    { key: "links", table: placeLinks, lastVersion: placeLinks.version, covered: {}, now },
    async (tx, version) => {
      await tx.insert(placeLinks).values({ version, data });
    },
  );
}

export async function loadPlaceLinks(db: Db, version: number): Promise<PlaceLinks | null> {
  const rows = await db.select({ data: placeLinks.data }).from(placeLinks).where(eq(placeLinks.version, version));
  return rows[0]?.data ?? null;
}

/** The links in use; none before the first run. */
export async function currentPlaceLinks(db: Db): Promise<PlaceLinks> {
  const live = await readVersion<LinksMeta>(db, "links");
  return (live && (await loadPlaceLinks(db, live.version))) ?? {};
}
