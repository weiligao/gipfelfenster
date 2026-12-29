import { describe, expect, it } from "vitest";
import { parseSacHuts } from "./huts";

const geom = Uint8Array.from(Buffer.from("47500001080800000101000000000000000c0844410000000036903141", "hex"));

describe("parseSacHuts", () => {
  it("reads a hut's name, position and page", () => {
    const url_sac_de = "https://www.sac-cas.ch/de/huetten-und-touren/sac-tourenportal/2147000036";
    const [hut] = parseSacHuts([{ name: "Blüemlisalphütte SAC", url_sac_de, geom }]);
    expect(hut).toMatchObject({ name: "Blüemlisalphütte SAC", url: url_sac_de });
    expect(hut?.position.lat).toBeCloseTo(46.51, 2);
    expect(hut?.position.lon).toBeCloseTo(7.77, 2);
  });

  it("fails when the file's columns change", () => {
    expect(() => parseSacHuts([{ name: "Hütte", geom }])).toThrow();
  });
});
