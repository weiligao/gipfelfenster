import { NextResponse, type NextRequest } from "next/server";
import { getMessages, type Locale } from "@/lib/i18n";
import { apiLocale } from "@/lib/i18n/locale";
import { lineAsDone, parseStages, type StageRef } from "@/lib/tours/combined";
import { gpxFileName, toCombinedGpx, type TourTrack } from "@/lib/tours/gpx";
import { appDb } from "@/server/db/client";
import { combinedUses } from "@/server/search";
import { loadTourTrack } from "@/server/tours/geometry";

/** The stages that have a line, each as it is done. */
async function tracksOf(refs: readonly StageRef[], locale: Locale): Promise<TourTrack[]> {
  const stages = await combinedUses(refs);
  const tracks = await Promise.all(
    stages.map(async ({ id, use }) => {
      const track = await loadTourTrack(appDb(), id, locale);
      return track && { ...track, line: lineAsDone(track.line, use) };
    }),
  );
  return tracks.filter((track) => track !== null);
}

/** A tour put together from stages as one GPX file. Kept by the CDN like a tour's; it calls no third-party API. */
export async function GET(request: NextRequest) {
  const refs = parseStages(request.nextUrl.searchParams.get("stages") ?? "");
  const locale = apiLocale(request.nextUrl.searchParams);
  const tracks = refs ? await tracksOf(refs, locale) : [];
  if (tracks.length === 0) {
    return NextResponse.json({ error: "No route" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const { title } = getMessages(locale).combined;
  return new NextResponse(toCombinedGpx(title, tracks), {
    headers: {
      "Content-Type": "application/gpx+xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="${gpxFileName(title)}"`,
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
