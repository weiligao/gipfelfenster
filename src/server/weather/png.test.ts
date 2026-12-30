import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { MAP_GRID } from "@/lib/weather/maps";
import { classPng } from "./png";

const { width, height } = MAP_GRID;

describe("classPng", () => {
  it("has two pixels a byte, each the number of its class, and class 0 see-through", () => {
    const classes = new Uint8Array(width * height);
    classes.set([2, 1, 0, 1]);
    // The second row's first pixel.
    classes[width] = 2;
    const png = classPng(classes, ["#112233", "#445566"]);
    const chunk = (type: string) => {
      const at = png.indexOf(type, 0, "latin1");
      return png.subarray(at + 4, at + 4 + png.readUInt32BE(at - 4));
    };
    expect([chunk("IHDR").readUInt32BE(0), chunk("IHDR").readUInt32BE(4)]).toEqual([width, height]);
    expect(chunk("PLTE").toString("hex")).toBe("112233112233445566");
    expect([...chunk("tRNS")]).toEqual([0]);
    const rows = inflateSync(chunk("IDAT"));
    const stride = 1 + width / 2;
    expect(rows).toHaveLength(stride * height);
    expect([...rows.subarray(0, 3)]).toEqual([0, 0x21, 0x01]);
    expect([...rows.subarray(stride, stride + 2)]).toEqual([0, 0x20]);
  });
});
