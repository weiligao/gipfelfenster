import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as GoogleModule from "@/server/auth/google";

const mocks = vi.hoisted(() => ({
  googleSub: vi.fn(),
  signInWithGoogle: vi.fn(),
  getSessionUser: vi.fn(),
  createSession: vi.fn(),
  addFavorite: vi.fn(),
}));
vi.mock("@/server/auth/google", async (importOriginal) => ({
  ...(await importOriginal<typeof GoogleModule>()),
  googleSub: mocks.googleSub,
  signInWithGoogle: mocks.signInWithGoogle,
}));
vi.mock("@/server/auth/session", () => ({
  getSessionUser: mocks.getSessionUser,
  createSession: mocks.createSession,
  hasSessionCookie: () => false,
  sessionCookie: (value: string) => ({ name: "__Host-session", value }),
}));
vi.mock("@/server/favorites", () => ({ addFavorite: mocks.addFavorite }));
vi.mock("@/server/rate-limit", () => ({ checkRateLimit: () => Promise.resolve({ ok: true }) }));

import { encodeFlow, GOOGLE_COOKIE } from "@/server/auth/google";
import { GET } from "./route";

const flow = { state: "s", verifier: "v", next: "/fr/tour/12", favorite: 12 };

async function callback(query: string, cookie = encodeFlow(flow)) {
  const headers = { cookie: `${GOOGLE_COOKIE}=${cookie}` };
  const response = await GET(new NextRequest(`https://gipfel.test/api/auth/google/callback?${query}`, { headers }));
  return { to: response.headers.get("location"), session: response.cookies.get("__Host-session")?.value, response };
}

beforeEach(() => {
  mocks.googleSub.mockReset().mockResolvedValue("123");
  mocks.signInWithGoogle.mockReset().mockResolvedValue({ userId: "u1" });
  mocks.getSessionUser.mockReset().mockResolvedValue(null);
  mocks.createSession.mockReset().mockResolvedValue("token");
  mocks.addFavorite.mockReset().mockResolvedValue("added");
});

describe("GET /api/auth/google/callback", () => {
  it("signs in, marks the tour whose star led here, and returns to the page", async () => {
    const { to, session, response } = await callback("code=c&state=s");
    expect(to).toBe("https://gipfel.test/fr/tour/12");
    expect(session).toBe("token");
    expect(mocks.addFavorite).toHaveBeenCalledWith("u1", 12);
    expect(response.cookies.get(GOOGLE_COOKIE)?.value).toBe("");
  });

  it("signs in also when the tour can't be marked", async () => {
    mocks.addFavorite.mockRejectedValue(new Error("no database"));
    expect(await callback("code=c&state=s")).toMatchObject({ to: "https://gipfel.test/fr/tour/12", session: "token" });
  });

  it("links Google to the signed-in account without a new session", async () => {
    mocks.getSessionUser.mockResolvedValue("u1");
    const { session } = await callback("code=c&state=s", encodeFlow({ ...flow, favorite: null }));
    expect(mocks.signInWithGoogle).toHaveBeenCalledWith("123", "u1");
    expect(session).toBeUndefined();
    expect(mocks.addFavorite).not.toHaveBeenCalled();
  });

  it.each(["code=c&state=forged", "error=access_denied&state=s"])("refuses ?%s", async (query) => {
    const { to, session } = await callback(query);
    expect(to).toBe("https://gipfel.test/fr/login?error=google");
    expect(session).toBeUndefined();
    expect(mocks.googleSub).not.toHaveBeenCalled();
  });

  it("says so when Google refuses the code or the account belongs to another", async () => {
    mocks.googleSub.mockRejectedValueOnce(new Error("invalid_grant"));
    expect((await callback("code=c&state=s")).to).toBe("https://gipfel.test/fr/login?error=google");
    mocks.signInWithGoogle.mockResolvedValue({ error: "in_use" });
    expect(await callback("code=c&state=s")).toMatchObject({
      to: "https://gipfel.test/fr/login?error=google_in_use",
      session: undefined,
    });
  });
});
