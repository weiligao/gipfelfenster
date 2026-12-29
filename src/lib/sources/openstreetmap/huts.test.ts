import { describe, expect, it } from "vitest";
import { parseHuts } from "./huts";

const inn = {
  type: "node",
  id: 1,
  lat: 46.58,
  lon: 8.39,
  tags: { amenity: "cafe", name: "Belvédère", website: "http://a.ch/" },
};

describe("parseHuts", () => {
  it("reads nodes and buildings with any of the tags for a website", () => {
    const building = {
      type: "way",
      id: 2,
      center: { lat: 46.6, lon: 8.6 },
      tags: { name: "Hütte", "contact:website": "b.ch" },
    };
    expect(parseHuts({ elements: [inn, building] })).toEqual([
      { name: "Belvédère", position: { lat: 46.58, lon: 8.39 }, url: "http://a.ch/" },
      { name: "Hütte", position: { lat: 46.6, lon: 8.6 }, url: "https://b.ch/" },
    ]);
  });

  it("leaves out what can't be linked", () => {
    expect(parseHuts({ elements: [{ ...inn, tags: { ...inn.tags, website: "javascript:alert(1)" } }] })).toEqual([]);
  });

  it("fails on an answer the server cut short", () => {
    expect(() => parseHuts({ remark: "runtime error: Query timed out", elements: [inn] })).toThrow("timed out");
  });
});
