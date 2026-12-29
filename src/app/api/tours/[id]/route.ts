import { NextResponse, type NextRequest } from "next/server";
import type { TourWithRoutes } from "@/lib/tours/summary";
import { apiLocale } from "@/lib/i18n/locale";
import { parseTourSearch, swissDate } from "@/lib/tour-search";
import { searchTour } from "@/server/search";

/**
 * One tour of the page's search with its values for the day, for the map's card: the same
 * parameters as the page's URL. Answered like `/api/tours`; also a tour the
 * filters leave out; 404 when there is none with this ID.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse<TourWithRoutes | { error: string }>> {
  const { id } = await params;
  const query = request.nextUrl.searchParams;
  const search = parseTourSearch(Object.fromEntries([...query.keys()].map((key) => [key, query.getAll(key)])));
  const tour = await searchTour(Number(id), search, swissDate(new Date()), apiLocale(query));
  const headers = { "Cache-Control": "private, no-store" };
  return tour === null
    ? NextResponse.json({ error: "No such tour" }, { status: 404, headers })
    : NextResponse.json(tour, { headers });
}
