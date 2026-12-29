import { NextResponse, type NextRequest } from "next/server";
import { apiLocale } from "@/lib/i18n/locale";
import { gpxFileName, toGpx } from "@/lib/tours/gpx";
import { appDb } from "@/server/db/client";
import { loadTourTrack } from "@/server/tours/geometry";

/** A tour's route as a GPX file to download. Kept by the CDN like its geometry; it calls no third-party API. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const track = /^\d{1,9}$/.test(id)
    ? await loadTourTrack(appDb(), Number(id), apiLocale(request.nextUrl.searchParams))
    : null;
  if (track === null) {
    return NextResponse.json({ error: "No route" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return new NextResponse(toGpx(track), {
    headers: {
      "Content-Type": "application/gpx+xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="${gpxFileName(track.title)}"`,
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
