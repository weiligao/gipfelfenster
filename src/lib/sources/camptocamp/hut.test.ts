import { describe, expect, it } from "vitest";
import { hutWebsite, parseHutList } from "./hut";

describe("parseHutList", () => {
  it("reads the huts with a position, and counts the others", () => {
    const hut = {
      document_id: 1971487,
      locales: [{ lang: "fr", title: "Gafadurahütte" }],
      geometry: { geom: '{"type": "Point", "coordinates": [1065153.867349, 5972508.974039]}' },
    };
    const { total, count, huts } = parseHutList({ total: 502, documents: [hut, { ...hut, geometry: null }] });
    expect({ total, count }).toEqual({ total: 502, count: 2 });
    expect(huts).toHaveLength(1);
    expect(huts[0]).toMatchObject({ id: "1971487", name: "Gafadurahütte" });
    expect(huts[0]?.position.lat).toBeCloseTo(47.19, 1);
  });
});

describe("hutWebsite", () => {
  it("has a hut's own website, not its page at the SAC", () => {
    expect(hutWebsite({ url: "http://www.aneuve.ch" })).toBe("http://www.aneuve.ch/");
    expect(hutWebsite({ url: "https://www.sac-cas.ch/de/huette" })).toBeNull();
    expect(hutWebsite({ url: null })).toBeNull();
  });
});
