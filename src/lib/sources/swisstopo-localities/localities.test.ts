import { describe, expect, it } from "vitest";
import { nearestLocality, parseLocalities } from "./localities";

// The directory's header and a few rows, as swisstopo publishes them (with a byte order mark).
const CSV = [
  "﻿Ortschaftsname;PLZ4;Zusatzziffer;ZIP_ID;Gemeindename;BFS-Nr;Kantonskürzel;Adressenanteil;E;N;Sprache;Validity",
  "Lausanne 25;1000;25;125;Lausanne;5586;VD;100 %;6.682260866528957;46.55959830624492;fr;2008-07-01",
  "Andermatt;6490;00;3522;Andermatt;1202;UR;100 %;8.596301292949178;46.63552159989105;de;2008-07-01",
  "St. Moritz;7500;00;4293;St. Moritz;3787;GR;99.618 %;9.833532039744224;46.48553273370204;rm;2008-07-01",
  "St. Moritz;7500;00;4293;Celerina/Schlarigna;3782;GR;0.382 %;9.8668960341528;46.494032350580966;rm;2008-07-01",
  "Göschenen;6487;00;3517;Göschenen;1206;UR;100 %;8.5869;46.6676;de;2008-07-01",
  "",
].join("\r\n");

describe("parseLocalities", () => {
  it("keeps each locality once and leaves out numbered postal districts", () => {
    expect(parseLocalities(CSV)).toEqual([
      { name: "Andermatt", postcode: "6490", position: { lon: 8.596301292949178, lat: 46.63552159989105 } },
      { name: "St. Moritz", postcode: "7500", position: { lon: 9.833532039744224, lat: 46.48553273370204 } },
      { name: "Göschenen", postcode: "6487", position: { lon: 8.5869, lat: 46.6676 } },
    ]);
  });

  it("refuses a file without the expected columns", () => {
    expect(() => parseLocalities("Name;PLZ\nAndermatt;6490")).toThrow("Ortschaftsname");
  });
});

describe("nearestLocality", () => {
  it("names the locality nearest to an access point", () => {
    const localities = parseLocalities(CSV);
    // Oberalppass, about 6 km west-southwest of Andermatt's point… and further from Göschenen.
    expect(nearestLocality({ lon: 8.6701, lat: 46.6621 }, localities)?.name).toBe("Andermatt");
    expect(nearestLocality({ lon: 8.58, lat: 46.67 }, localities)?.name).toBe("Göschenen");
    expect(nearestLocality({ lon: 8.6, lat: 46.6 }, [])).toBeNull();
  });
});
