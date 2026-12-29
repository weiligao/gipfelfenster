import { expect, it } from "vitest";
import { parseOfficialStops } from "./stops";

const HEADER =
  "\uFEFFxtf_id,Name,Nummer,Abkuerzung,Transportunternehmen_Nummer,Transportunternehmen_Abkuerzung,Betriebspunkttyp_Code,Betriebspunkttyp_Bezeichnung,Verkehrsmittel_Code,Verkehrsmittel_Bezeichnung,Gemeinde_Nummer,Gemeinde_Name,Gueltigkeit_BeginnGueltigkeit,Gueltigkeit_EndeGueltigkeit,Gueltigkeit_Stand,rUebergeordneteHaltestelle,E,N,H";

it("reads the stops passengers can use, with their number, name, position and elevation", () => {
  const stops = parseOfficialStops(
    [
      HEADER,
      'ch14uvag00246130,"Zweisimmen, Sparenmoos",8510414,,351,AFA,VP,Haltestelle,A,Bus,794,Zweisimmen,20230511,,20261220,,2592361,1155523,1633',
      "x1,Abzweigung,8500001,,1,SBB,B,Dienststation,B,Zug,794,Zweisimmen,20230511,,20261220,,2592361,1155523,1633",
      "x2,Ohne Verkehrsmittel,8500002,,1,SBB,VP,Haltestelle,,,794,Zweisimmen,20230511,,20261220,,2592361,1155523,1633",
      "",
    ].join("\r\n"),
  );
  expect(stops).toEqual([
    {
      id: "8510414",
      name: "Zweisimmen, Sparenmoos",
      elevationM: 1633,
      lon: expect.closeTo(7.339, 3),
      lat: expect.closeTo(46.551, 3),
    },
  ]);
});

it("fails on a file without the expected columns", () => {
  expect(() => parseOfficialStops("Name,Nummer")).toThrow("no column Betriebspunkttyp_Bezeichnung");
});
