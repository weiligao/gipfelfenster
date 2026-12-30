import { NextResponse, type NextRequest } from "next/server";
import { DAY_PARTS, WEATHER_LAYERS } from "@/lib/weather/maps";
import { isDate, isVersion } from "@/lib/versioned-address";
import { appDb } from "@/server/db/client";
import { loadWeatherMap } from "@/server/weather/store";

/** The address names the forecast's version, so a picture never changes. After a day no page asks for it any more. */
const CACHE_CONTROL = "public, max-age=86400, s-maxage=86400, immutable";

/**
 * A weather map as a PNG (`src/lib/weather/maps.ts`), from the database; the CDN has most answers. It calls no
 * third-party API.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ version: string; day: string; part: string; layer: string }> },
) {
  const asked = await params;
  const part = DAY_PARTS.find((known) => known === asked.part);
  const layer = WEATHER_LAYERS.find((known) => known === asked.layer);
  const isKnown = isVersion(asked.version) && isDate(asked.day);
  const map =
    isKnown && part && layer
      ? await loadWeatherMap(appDb(), Number(asked.version), { day: asked.day, part, layer })
      : null;
  if (!map) {
    return NextResponse.json({ error: "No such map" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return new NextResponse(new Uint8Array(map), {
    headers: { "Content-Type": "image/png", "Cache-Control": CACHE_CONTROL },
  });
}
