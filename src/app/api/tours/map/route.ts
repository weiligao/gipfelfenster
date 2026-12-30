import { NextResponse, type NextRequest } from "next/server";
import type { TourMarker } from "@/lib/tours/summary";
import { apiLocale } from "@/lib/i18n/locale";
import { parseTourSearch, swissDate } from "@/lib/tour-search";
import { visitorMarks } from "@/server/favorites";
import { searchMarkers } from "@/server/search";

/**
 * Every tour matching the home page's search, as markers for the map: the same parameters as
 * the page's URL, whatever its page. Answered like `/api/tours`, and like it not kept by the CDN:
 * there are too many combinations of filters for a second visitor to ask for the same one.
 */
export async function GET(request: NextRequest): Promise<NextResponse<{ tours: TourMarker[] }>> {
  const params = request.nextUrl.searchParams;
  const search = parseTourSearch(Object.fromEntries([...params.keys()].map((key) => [key, params.getAll(key)])));
  const tours = await searchMarkers(
    search,
    swissDate(new Date()),
    apiLocale(params),
    (await visitorMarks(request)) ?? undefined,
  );
  return NextResponse.json({ tours }, { headers: { "Cache-Control": "private, no-store" } });
}
