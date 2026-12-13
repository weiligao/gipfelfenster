import "server-only";
import { mapRoute } from "@/lib/catalogue/camptocamp";
import route1190193 from "@/lib/catalogue/fixtures/route-1190193.json";
import route1288231 from "@/lib/catalogue/fixtures/route-1288231.json";
import route1489451 from "@/lib/catalogue/fixtures/route-1489451.json";
import route157754 from "@/lib/catalogue/fixtures/route-157754.json";
import route1968037 from "@/lib/catalogue/fixtures/route-1968037.json";
import route48889 from "@/lib/catalogue/fixtures/route-48889.json";
import type { Stop } from "@/lib/catalogue/gtfs-stops";
import { trimRoute } from "@/lib/catalogue/trim";
import type { Db } from "@/server/db/query";
import { replaceStops, saveRoute, setMeta, writeDayTours } from "./store";

/**
 * A small catalogue from the test fixtures, for the query tests and the browser tests
 * (`e2e/seed.ts`). The stops are made up: real names, invented IDs, placed a few hundred
 * metres from the fixtures' access points (one is too far away, so its route drops out).
 */

const STOPS: Stop[] = [
  { id: "8501001", name: "Gruebe", lon: 7.4854, lat: 46.5185 }, // 48889
  { id: "8501002", name: "Oberalppass", lon: 8.6701, lat: 46.6621 }, // 157754 start
  { id: "8501003", name: "Andermatt", lon: 8.5934, lat: 46.6385 }, // 157754 end
  { id: "8501004", name: "Lauenen", lon: 7.3224, lat: 46.44 }, // 1190193
  { id: "8501005", name: "Les Diablerets", lon: 7.155, lat: 46.38 }, // 1288231, too far
  { id: "8501006", name: "Färnigen", lon: 8.529, lat: 46.736 }, // 1968037
  { id: "8501007", name: "Les Paccots", lon: 6.949, lat: 46.523 }, // 1489451 one end
  { id: "8501008", name: "Semsales", lon: 6.9269, lat: 46.574 }, // 1489451 other end
];

const ROUTES: unknown[] = [route48889, route157754, route1190193, route1288231, route1968037, route1489451];

export async function seedSample(db: Db, now: Date): Promise<void> {
  await replaceStops(db, STOPS, now);
  for (const raw of ROUTES) {
    // The fixtures were saved without a version.
    const payload = trimRoute(raw) as { document_id: number; version?: number };
    await saveRoute(db, { id: payload.document_id, version: payload.version ?? 1, payload, fetchedAt: now });
  }
  const mappings = ROUTES.map((raw) => mapRoute(raw, now.toISOString()));
  const coverage = await writeDayTours(db, mappings, now);
  await setMeta(db, "catalogue", { importedAt: now.toISOString(), coverage }, now);
}
