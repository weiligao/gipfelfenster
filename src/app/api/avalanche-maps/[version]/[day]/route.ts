import { NextResponse, type NextRequest } from "next/server";
import { isDate, isVersion } from "@/lib/versioned-address";
import { loadDangerAreas } from "@/server/avalanche/store";
import { appDb } from "@/server/db/client";

/** The address names the bulletin's version, so an answer never changes. After a day no page asks for it any more. */
const CACHE_CONTROL = "public, max-age=86400, s-maxage=86400, immutable";

/**
 * A day's avalanche danger per warning region (`src/lib/avalanche/map.ts`), from the database; the CDN has most answers.
 * It calls no third-party API.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ version: string; day: string }> }) {
  const { version, day } = await params;
  const areas = isVersion(version) && isDate(day) ? await loadDangerAreas(appDb(), Number(version), day) : null;
  if (!areas) {
    return NextResponse.json({ error: "No such map" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({ areas }, { headers: { "Cache-Control": CACHE_CONTROL } });
}
