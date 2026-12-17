import { NextResponse, type NextRequest } from "next/server";
import { swissDate } from "@/lib/tour-search";
import type { TravelStop } from "@/lib/travel/stop";
import { findStations } from "@/server/search";

/**
 * The station field's suggestions: up to 8 Swiss stops matching `q`. Answered from the stop
 * names the search keeps in memory (read once a day); it calls no third-party API. The answer
 * depends on `q` only, so the CDN keeps it for a day and most requests never reach the function.
 */
export async function GET(request: NextRequest): Promise<NextResponse<TravelStop[]>> {
  const query = (request.nextUrl.searchParams.get("q") ?? "").slice(0, 60);
  const stops = await findStations(query, swissDate(new Date()));
  return NextResponse.json(stops, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
}
