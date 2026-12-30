import "server-only";
import { eq, sql } from "drizzle-orm";
import { lonLatToLv95 } from "@/lib/geo";
import type { GradedFerrata } from "@/lib/sources/openstreetmap/via-ferratas";
import { namedFerratas, parsePieces, type KnownFerrata, type RoadName } from "@/lib/sources/via-ferratas/ferrata";
import { ferrataLeg, planFerratas } from "@/lib/sources/via-ferratas/tour";
import { GRADE_RECORD, gradeRecordId } from "@/lib/tours/ferrata-grade";
import type { NamedPlaces } from "@/lib/tours/named-places";
import { queryRows, type Db } from "@/server/db/query";
import { meta } from "@/server/db/schema";
import type { readElevations } from "@/server/sources/swissaltiregio/elevation";
import { replaceTours } from "@/server/tours/replace";

export interface FerratasResult {
  importedAt: string;
  /** swisstopo's via ferratas that OpenStreetMap grades: the next run compares its own. */
  graded: number;
  tours: number;
  /** Those with a stop near their foot. */
  withStops: number;
  /** Camptocamp's tours that got a grade. */
  filled: number;
}

/** How many of the last run's graded via ferratas must be left: with fewer, an answer has only a part of them. */
const MIN_KEPT = 0.9;

/**
 * The import of swisstopo's via ferratas with OpenStreetMap's grades (see docs/ARCHITECTURE.md): replaces the source's
 * tours and the grades of Camptocamp's in one transaction. The Camptocamp import must have run before.
 */
export async function runFerratasImport({
  db,
  pieces,
  names,
  osm,
  elevationsOf,
  places,
  now = () => new Date(),
}: {
  db: Db;
  /** swisstopo's features. */
  pieces: readonly unknown[];
  names: readonly RoadName[];
  osm: readonly GradedFerrata[];
  elevationsOf: typeof readElevations;
  /** The summits, passes, huts and stops that name places on the via ferratas. */
  places: NamedPlaces;
  now?: () => Date;
}): Promise<FerratasResult & { added: string[]; ungraded: string[] }> {
  const at = now();
  const plan = planFerratas(namedFerratas(parsePieces(pieces), names), osm, await camptocampFerratas(db));
  const { added, filled, graded, ungraded } = plan;
  const before = await lastGraded(db);
  if (added.length === 0 || graded < before * MIN_KEPT) {
    throw new Error(
      `Only ${graded} graded via ferratas, ${before} before, ${added.length} to add; nothing was changed.`,
    );
  }
  const elevations = await elevationsOf(added.flatMap(({ line }) => line.map((vertex) => lonLatToLv95(vertex))));
  let next = 0;
  const mapped = added.map((entry) => {
    const from = next;
    next += entry.line.length;
    const { id, name } = entry.ferrata;
    return { attributes: { id, name }, leg: ferrataLeg(entry, elevations.slice(from, next), places) };
  });
  const grades = [
    ...added.map(({ ferrata, grade }) => ({ id: gradeRecordId("via_ferratas", ferrata.id), grade })),
    ...filled,
  ];
  const result = await replaceTours(
    db,
    "via_ferratas",
    mapped,
    at,
    (counts): FerratasResult => ({ importedAt: at.toISOString(), graded, ...counts, filled: filled.length }),
    grades.map(({ id, grade }) => ({ kind: GRADE_RECORD, externalId: id, payload: grade })),
  );
  return { ...result, added: added.map(({ ferrata }) => ferrata.name), ungraded };
}

/** 0 before the first run. */
async function lastGraded(db: Db): Promise<number> {
  const [row] = await db.select({ value: meta.value }).from(meta).where(eq(meta.key, "via_ferratas"));
  return (row?.value as FerratasResult | undefined)?.graded ?? 0;
}

/** Camptocamp's via ferratas, those listed under another tour too. */
async function camptocampFerratas(db: Db): Promise<KnownFerrata[]> {
  const rows = await queryRows<{
    external_id: string;
    title: string;
    has_grade: boolean;
    points: KnownFerrata["points"];
    starts: KnownFerrata["starts"];
    line: { coordinates: [lon: number, lat: number][] } | null;
  }>(
    db,
    sql`
    SELECT l.external_id, l.title, l.grade_label IS NOT NULL AS has_grade,
      (SELECT ST_AsGeoJSON(ll.line)::json FROM leg_lines ll WHERE ll.leg_id = l.id AND ll.source = l.source) AS line,
      coalesce((
        SELECT json_agg(json_build_object('name', n.name,
          'position', json_build_object('lon', ST_X(n.position), 'lat', ST_Y(n.position))))
        FROM leg_points p JOIN nodes n ON n.id = p.node_id WHERE p.leg_id = l.id
      ), '[]'::json) AS points,
      coalesce((
        SELECT json_agg(json_build_object('name', n.name,
          'position', json_build_object('lon', ST_X(n.position), 'lat', ST_Y(n.position))))
        FROM leg_access_points p JOIN nodes n ON n.id = p.node_id WHERE p.leg_id = l.id
      ), '[]'::json) AS starts
    FROM legs l
    WHERE l.source = 'camptocamp' AND l.activity = 'via_ferrata'
    ORDER BY l.id`,
  );
  return rows.map(({ external_id, title, has_grade, points, starts, line }) => ({
    externalId: external_id,
    title,
    hasGrade: has_grade,
    points,
    starts,
    line: line?.coordinates.map(([lon, lat]) => ({ lon, lat })) ?? null,
  }));
}
