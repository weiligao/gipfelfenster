import { describe, expect, it, vi } from "vitest";
import { getWithRetry } from "./http";

const URL_ = "https://data.example/file.csv";
const options = (fetchFn: typeof fetch) => ({ fetch: fetchFn, sleep: () => Promise.resolve(), userAgent: "test" });

describe("getWithRetry", () => {
  it("answers null for a file the server doesn't have", async () => {
    const fetchFn = vi.fn(() => Promise.resolve(new Response("", { status: 404 })));
    await expect(getWithRetry(URL_, options(fetchFn))).resolves.toBeNull();
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("tries a failed request once more", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error("timeout"))
      .mockResolvedValueOnce(new Response("ok"));
    const response = await getWithRetry(URL_, options(fetchFn));
    await expect(response?.text()).resolves.toBe("ok");
  });

  it("fails when the second try fails too", async () => {
    const fetchFn = vi.fn(() => Promise.resolve(new Response("", { status: 503 })));
    await expect(getWithRetry(URL_, options(fetchFn))).rejects.toThrow("data.example answered 503");
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });
});
