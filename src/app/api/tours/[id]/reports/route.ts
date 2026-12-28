import { NextResponse, type NextRequest } from "next/server";
import { swissDate } from "@/lib/tour-search";
import { appDb } from "@/server/db/client";
import { loadTourReports } from "@/server/reports/store";

/** New reports come twice a day: the CDN keeps an answer for an hour. */
const CACHE_CONTROL = "public, max-age=300, s-maxage=3600";

/** Every report of one tour, for its page when someone asks for more than the last ones. It calls no third-party API. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // A Postgres integer has at most ten digits; nine cover every tour ID.
  if (!/^\d{1,9}$/.test(id)) {
    return NextResponse.json({ error: "No such tour" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const reports = await loadTourReports(appDb(), Number(id), swissDate(new Date()));
  return NextResponse.json(reports, { headers: { "Cache-Control": CACHE_CONTROL } });
}
