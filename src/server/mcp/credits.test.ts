import { describe, expect, it } from "vitest";
import type { Sourced } from "@/lib/sourced";
import { Credits } from "./credits";

const LICENSE = { name: "CC BY-SA 3.0", url: "https://creativecommons.org/licenses/by-sa/3.0/" };
const sourced = <T>(value: T, more: Partial<Sourced<T>> = {}): Sourced<T> => ({
  value,
  source: { name: "Camptocamp", url: "https://www.camptocamp.org/routes/1" },
  license: LICENSE,
  asOf: "2026-12-14T03:00:00.000Z",
  method: "stated",
  ...more,
});

describe("Credits", () => {
  it("gives the plain values and lists their source once, with what is stated and what calculated", () => {
    const credits = new Credits();
    expect(credits.take("ascent_m", sourced(1000))).toBe(1000);
    expect(credits.take("ascent_m", sourced(900))).toBe(900);
    expect(credits.take("target", sourced("Gipfel", { method: "calculated" }))).toBe("Gipfel");
    expect(credits.take("grade", null)).toBeNull();
    expect(credits.list()).toEqual([
      {
        name: "Camptocamp",
        license: LICENSE,
        url: "https://www.camptocamp.org/routes/1",
        as_of: "2026-12-14T03:00:00.000Z",
        stated: ["ascent_m"],
        calculated: ["target"],
      },
    ]);
  });

  it("names no single address or time for values that have different ones", () => {
    const credits = new Credits();
    credits.take("ascent_m", sourced(1));
    credits.take(
      "ascent_m",
      sourced(2, { source: { name: "Camptocamp", url: "https://www.camptocamp.org/routes/2" }, asOf: "2026-12-07" }),
    );
    expect(credits.list()).toMatchObject([{ url: undefined, as_of: undefined }]);
  });

  it("keeps a source's two licenses apart", () => {
    const credits = new Credits();
    credits.take("title", sourced("Tour"));
    const reports = { name: "CC BY-NC-ND 3.0", url: "https://creativecommons.org/licenses/by-nc-nd/3.0/" };
    credits.take("report_urls", sourced([], { license: reports }));
    expect(credits.list().map(({ license }) => license)).toEqual([LICENSE, reports]);
  });
});
