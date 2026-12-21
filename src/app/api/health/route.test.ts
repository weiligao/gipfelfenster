import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_AGE_HOURS } from "@/lib/health";
import { appDb } from "@/server/db/client";
import { GET } from "./route";

vi.mock("@/server/db/client", () => ({ appDb: vi.fn() }));

const NOW = new Date("2026-12-21T06:00:00Z");
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000);

/** A database whose `meta` rows were all written `hours` ago, or whose read fails. */
function serveMeta(rows: Array<{ key: string; updatedAt: Date }> | Error) {
  const from = rows instanceof Error ? vi.fn().mockRejectedValue(rows) : vi.fn().mockResolvedValue(rows);
  vi.mocked(appDb).mockReturnValue({ select: () => ({ from }) } as unknown as ReturnType<typeof appDb>);
}
const allWritten = (hours: number) => Object.keys(MAX_AGE_HOURS).map((key) => ({ key, updatedAt: hoursAgo(hours) }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("GET /api/health", () => {
  it("answers 200, cached briefly, when every job's data is fresh", async () => {
    serveMeta(allWritten(3));
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("public, s-maxage=300");
    const body = (await response.json()) as { ok: boolean; data: unknown[] };
    expect(body.ok).toBe(true);
    expect(body.data).toContainEqual({ name: "travel", ageHours: 3, maxAgeHours: 36, ok: true });
  });

  it("answers 503, not cached, when a job's data is too old", async () => {
    serveMeta([...allWritten(3).filter(({ key }) => key !== "travel"), { key: "travel", updatedAt: hoursAgo(40) }]);
    const response = await GET();
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(((await response.json()) as { data: unknown[] }).data).toContainEqual({
      name: "travel",
      ageHours: 40,
      maxAgeHours: 36,
      ok: false,
    });
  });

  it("answers 503 without the error's details when the database can't be read", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    serveMeta(new Error("connect ECONNREFUSED 10.0.0.1:5432"));
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false, error: "Database unavailable" });
    expect(log).toHaveBeenCalledWith("Health check failed: connect ECONNREFUSED 10.0.0.1:5432");
  });
});
