import { describe, expect, it, vi } from "vitest";
import { checkLinks } from "./check";

type Answer = number | { to: string } | { code: string };

/** A web where only these addresses answer. */
function web(answers: Record<string, Answer>) {
  const fetchMock = vi.fn(async (input: Parameters<typeof fetch>[0]) => {
    const url = String(input);
    const answer = answers[url] ?? { code: "ECONNREFUSED" };
    if (typeof answer === "object" && "code" in answer) {
      throw new TypeError("fetch failed", { cause: answer });
    }
    const response = new Response("page", { status: typeof answer === "number" ? answer : 200 });
    Object.defineProperty(response, "url", { value: typeof answer === "number" ? url : answer.to });
    return response;
  });
  const sleep = vi.fn(async (_ms: number) => {});
  return { fetch: fetchMock, sleep };
}

const stateOf = async (url: string, answers: Record<string, Answer>) =>
  (await checkLinks([url], web(answers))).get(url);

describe("checkLinks", () => {
  it.each([
    [200, "works"],
    [{ to: "https://a.ch/de/home" }, "works"],
    [{ to: "https://hut.a.ch/" }, "works"],
    [{ to: "https://domains-for-sale.com/a.ch" }, "moved"],
    [404, "gone"],
    [410, "gone"],
    [{ code: "ENOTFOUND" }, "gone"],
    [{ code: "ERR_TLS_CERT_ALTNAME_INVALID" }, "gone"],
    [403, "unclear"],
    [503, "unclear"],
    [{ code: "CERT_HAS_EXPIRED" }, "unclear"],
  ] as const)("takes %j as %s", async (answer, state) => {
    expect(await stateOf("https://a.ch/", { "https://a.ch/": answer })).toMatchObject({ state, url: "https://a.ch/" });
  });

  it("prefers https, and keeps http for a site without it", async () => {
    expect(await stateOf("http://a.ch/", { "https://a.ch/": 200 })).toMatchObject({
      state: "works",
      url: "https://a.ch/",
    });
    expect(await stateOf("http://a.ch/", { "http://a.ch/": 200 })).toMatchObject({
      state: "works",
      url: "http://a.ch/",
    });
  });

  it("opens each page once and pauses between those of one site", async () => {
    const options = web({ "https://a.ch/1": 200, "https://a.ch/2": 200, "https://b.ch/": 200 });
    const checked = await checkLinks(["https://a.ch/1", "https://b.ch/", "https://a.ch/2", "https://a.ch/1"], options);
    expect(checked.size).toBe(3);
    expect(options.fetch).toHaveBeenCalledTimes(3);
    expect(options.sleep).toHaveBeenCalledTimes(1);
  });
});
