import { NextResponse, type NextRequest } from "next/server";
import { appDb } from "@/server/db/client";
import { loadTourGeometry } from "@/server/tours/geometry";

/** Tours change with an import, at most weekly: the CDN keeps an answer for a day. */
const CACHE_CONTROL = "public, max-age=3600, s-maxage=86400";

/**
 * Where one tour goes, for the map: its line, if the source has one, and its waypoints. It
 * depends on the tour only, so most requests never reach the database; it calls no third-party API.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // A Postgres integer has at most ten digits; nine cover every tour ID.
  const geometry = /^\d{1,9}$/.test(id) ? await loadTourGeometry(appDb(), Number(id)) : null;
  if (geometry === null) {
    return NextResponse.json({ error: "No such tour" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json(geometry, { headers: { "Cache-Control": CACHE_CONTROL } });
}
