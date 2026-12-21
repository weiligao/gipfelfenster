import { NextResponse } from "next/server";
import { appDb } from "@/server/db/client";
import { checkDataHealth } from "@/server/health";

/** A healthy answer is kept by the CDN for 5 minutes, so polling costs one query per 5 minutes. */
const HEALTHY_CACHE_CONTROL = "public, s-maxage=300";
const NO_STORE = { "Cache-Control": "no-store" };

/**
 * GET /api/health: whether every background job wrote its data recently (`MAX_AGE_HOURS` in
 * src/lib/health.ts). Polled daily by .github/workflows/health.yml, which fails, and so
 * notifies the maintainer, on anything but 200. Reveals only the ages, no tour or visitor data.
 *
 * @success 200 - { ok: true, data: [{ name, ageHours, maxAgeHours, ok }] }
 * @error 503 - some data is missing or too old, or the database can't be read
 */
export async function GET() {
  let health;
  try {
    health = await checkDataHealth(appDb(), new Date());
  } catch (err) {
    // eslint-disable-next-line no-console -- the reason stays in the logs, not in the answer.
    console.error(`Health check failed: ${err instanceof Error ? err.message : String(err)}`);
    return NextResponse.json({ ok: false, error: "Database unavailable" }, { status: 503, headers: NO_STORE });
  }
  return NextResponse.json(health, {
    status: health.ok ? 200 : 503,
    headers: health.ok ? { "Cache-Control": HEALTHY_CACHE_CONTROL } : NO_STORE,
  });
}
