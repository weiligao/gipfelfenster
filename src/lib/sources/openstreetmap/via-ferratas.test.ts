import { describe, expect, it } from "vitest";
import { ferrataLevel, parseViaFerratas } from "./via-ferratas";

describe("ferrataLevel", () => {
  it.each([
    ["3", 3],
    ["4+", 4],
    ["3-", 3],
    ["K4", 4],
    ["3.5", 4],
    ["k3/4", 4],
    ["6.5", 6],
    ["0", null],
    ["C", null],
    ["", null],
  ])("reads %s as %s", (scale, level) => {
    expect(ferrataLevel(scale)).toBe(level);
  });
});

describe("parseViaFerratas", () => {
  const geometry = [
    { lat: 46.6, lon: 8.5 },
    { lat: 46.7, lon: 8.5 },
  ];

  it("reads a point, a way and a route with its ways", () => {
    const answer = {
      elements: [
        { type: "node", id: 1, lat: 46.6, lon: 8.5, tags: { via_ferrata_scale: "3" } },
        { type: "way", id: 2, geometry, tags: { via_ferrata_scale: "4+", name: "Steig" } },
        {
          type: "relation",
          id: 3,
          members: [{ type: "way", ref: 2, geometry: [geometry[0], null] }, { type: "node" }],
          tags: { via_ferrata_scale: "K5" },
        },
      ],
    };
    expect(parseViaFerratas(answer)).toEqual([
      expect.objectContaining({ type: "node", level: 3, name: null, vertices: [geometry[0]] }),
      {
        type: "way",
        url: "https://www.openstreetmap.org/way/2",
        name: "Steig",
        scale: "4+",
        level: 4,
        vertices: geometry,
      },
      expect.objectContaining({ type: "relation", level: 5, vertices: [geometry[0]] }),
    ]);
  });

  it("leaves out bridges, and what has no grade on the scale", () => {
    const elements = [
      { type: "way", id: 1, geometry, tags: { via_ferrata_scale: "2", bridge: "simple_suspension" } },
      { type: "way", id: 2, geometry, tags: { via_ferrata_scale: "0" } },
    ];
    expect(parseViaFerratas({ elements })).toEqual([]);
  });
});
