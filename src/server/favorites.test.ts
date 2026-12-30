import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeUpstash } from "../../e2e/fake-upstash";

vi.mock("@/server/redis", async () => {
  const { Redis } = await import("@upstash/redis");
  return { redis: new Redis({ url: "https://fake-upstash.test", token: "test", retry: false }) };
});
vi.mock("@/server/db/client", () => ({ appDb: () => ({}) }));
vi.mock("@/server/tours/load", () => ({ findFavorite: vi.fn() }));
vi.mock("@/server/search", () => ({ listedAs: vi.fn() }));

import { MAX_FAVORITES } from "@/lib/favorites";
import { createSession } from "@/server/auth/session";
import { createUser, deleteUser, USER_TTL_SECONDS } from "@/server/auth/users";
import { listedAs } from "@/server/search";
import { findFavorite } from "@/server/tours/load";
import { addFavorite, getFavorites, removeFavorite, visitorFavorites } from "./favorites";

let fake: ReturnType<typeof createFakeUpstash>;
/** Tours listed under another ID. */
let sameAs: Map<number, number>;

beforeEach(async () => {
  fake = createFakeUpstash();
  vi.stubGlobal("fetch", fake.fetch);
  sameAs = new Map();
  const listed = (id: number) => sameAs.get(id) ?? id;
  vi.mocked(listedAs).mockImplementation(async () => listed);
  vi.mocked(findFavorite).mockImplementation(async (_db, id) =>
    id === 404
      ? null
      : { id: listed(id), source: "camptocamp", externalId: `c${id}`, activity: "skitouring", title: `Tour ${id}` },
  );
  await createUser("u1");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("favorites", () => {
  it("adds and removes them, with the record at the source", async () => {
    await expect(addFavorite("u1", 12)).resolves.toBe("added");
    await expect(addFavorite("u1", 7)).resolves.toBe("added");
    expect((await getFavorites("u1")).sort((a, b) => a - b)).toEqual([7, 12]);
    const stored = fake.data.get("user:u1:favorites")?.value as Map<string, string>;
    expect(JSON.parse(stored.get("12") ?? "")).toEqual({
      source: "camptocamp",
      externalId: "c12",
      activity: "skitouring",
      title: "Tour 12",
    });

    await removeFavorite("u1", 12);
    await expect(getFavorites("u1")).resolves.toEqual([7]);
  });

  it("refuses a tour that doesn't exist, and more than the limit", async () => {
    await expect(addFavorite("u1", 404)).resolves.toBe("not_found");
    for (let id = 1; id <= MAX_FAVORITES; id += 1) {
      await addFavorite("u1", id);
    }
    await expect(addFavorite("u1", 1000)).resolves.toBe("too_many");
    // One it has already isn't one more.
    await expect(addFavorite("u1", 1)).resolves.toBe("added");
  });

  it("follows a tour that is listed under another one since, once, and removes it under both IDs", async () => {
    await addFavorite("u1", 12);
    await addFavorite("u1", 7);
    sameAs.set(12, 7);
    await expect(getFavorites("u1")).resolves.toEqual([7]);
    await removeFavorite("u1", 7);
    await expect(getFavorites("u1")).resolves.toEqual([]);
  });

  it("expire and are deleted with the account", async () => {
    await addFavorite("u1", 12);
    const { result } = fake.handle("/", JSON.stringify(["ttl", "user:u1:favorites"]), false).json as { result: number };
    expect(result).toBe(USER_TTL_SECONDS);
    await deleteUser("u1");
    expect(fake.keys()).toEqual([]);
  });
});

describe("visitorFavorites", () => {
  const visit = (token?: string) => ({
    headers: new Headers(token === undefined ? {} : { cookie: `__Host-session=${token}` }),
  });

  it("doesn't touch Redis without a session cookie", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await expect(visitorFavorites(visit())).resolves.toEqual(new Set());
    expect(fetch).not.toHaveBeenCalled();
  });

  it("has those of the account signed in, and none for a made-up cookie", async () => {
    await addFavorite("u1", 12);
    await expect(visitorFavorites(visit(await createSession("u1")))).resolves.toEqual(new Set([12]));
    await expect(visitorFavorites(visit("made-up"))).resolves.toEqual(new Set());
  });

  it("is null when Redis fails", async () => {
    const token = await createSession("u1");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await expect(visitorFavorites(visit(token))).resolves.toBeNull();
    vi.restoreAllMocks();
  });
});
