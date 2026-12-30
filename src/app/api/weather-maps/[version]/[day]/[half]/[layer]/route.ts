import { NextResponse, type NextRequest } from "next/server";
import { DAY_HALVES, WEATHER_LAYERS } from "@/lib/weather/maps";
import { appDb } from "@/server/db/client";
import { loadWeatherMap } from "@/server/weather/store";

/** The address names the forecast's version, so a picture never changes. After a day no page asks for it any more. */
const CACHE_CONTROL = "public, max-age=86400, s-maxage=86400, immutable";

/** Whether it is a date of the calendar, YYYY-MM-DD: the database refuses any other. */
function isDate(text: string): boolean {
  const date = new Date(`${text}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}

/**
 * A weather map as a PNG (`src/lib/weather/maps.ts`), from the database; the CDN has most answers. It calls no
 * third-party API.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ version: string; day: string; half: string; layer: string }> },
) {
  const asked = await params;
  const half = DAY_HALVES.find((known) => known === asked.half);
  const layer = WEATHER_LAYERS.find((known) => known === asked.layer);
  const isKnown = /^[1-9]\d{0,8}$/.test(asked.version) && isDate(asked.day);
  const map =
    isKnown && half && layer
      ? await loadWeatherMap(appDb(), Number(asked.version), { day: asked.day, half, layer })
      : null;
  if (!map) {
    return NextResponse.json({ error: "No such map" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return new NextResponse(new Uint8Array(map), {
    headers: { "Content-Type": "image/png", "Cache-Control": CACHE_CONTROL },
  });
}
