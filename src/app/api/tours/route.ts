import { NextResponse, type NextRequest } from "next/server";
import type { TourResults } from "@/lib/tours/summary";
import { apiLocale } from "@/lib/i18n/locale";
import { parseTourSearch, swissDate } from "@/lib/tour-search";
import { visitorFavorites } from "@/server/favorites";
import { searchDay } from "@/server/search";

/**
 * One page of the home page's results, for "Mehr anzeigen": the same parameters as the
 * page's URL. Answered from the search's memory and data cache, like the page itself; it
 * calls no third-party API.
 */
export async function GET(request: NextRequest): Promise<NextResponse<TourResults>> {
  const params = request.nextUrl.searchParams;
  const search = parseTourSearch(Object.fromEntries([...params.keys()].map((key) => [key, params.getAll(key)])));
  const { results } = await searchDay(search, swissDate(new Date()), apiLocale(params), {
    withLeftOut: true,
    // Without them, if they can't be read: the page says so.
    favorites: (await visitorFavorites(request)) ?? undefined,
  });
  return NextResponse.json(results, { headers: { "Cache-Control": "private, no-store" } });
}
