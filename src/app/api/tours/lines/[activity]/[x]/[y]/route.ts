import { NextResponse, type NextRequest } from "next/server";
import { ACTIVITIES, ACTIVITY_SLUG } from "@/lib/tour-search";
import { isLineTile } from "@/lib/tours/line-tiles";
import { appDb } from "@/server/db/client";
import { loadTourLines } from "@/server/tours/geometry";

/** As for one tour's geometry: tours change with an import, at most weekly. */
const CACHE_CONTROL = "public, max-age=3600, s-maxage=86400";

/** Every tile of the grid has three digits. */
const tileNumber = (text: string) => (/^\d{3}$/.test(text) ? Number(text) : -1);

/**
 * The lines of an activity's tours in one tile of the map (`src/lib/tours/line-tiles.ts`). It doesn't depend on the
 * filters, which the browser applies, so the CDN has most answers; it calls no third-party API.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ activity: string; x: string; y: string }> },
) {
  const { activity: slug, x, y } = await params;
  const activity = ACTIVITIES.find((candidate) => ACTIVITY_SLUG[candidate] === slug);
  const tile = { x: tileNumber(x), y: tileNumber(y) };
  if (!activity || !isLineTile(tile)) {
    return NextResponse.json({ error: "No such tile" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const lines = await loadTourLines(appDb(), activity, tile);
  return NextResponse.json({ lines }, { headers: { "Cache-Control": CACHE_CONTROL } });
}
