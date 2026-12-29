import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { readLiftOperators } from "./lift-operators";

let dir: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "feed-"));
  const files = {
    agency: ["agency_id,agency_url", "1,https://lift.ch", "2,https://sbb.ch", "3,https://other.ch"],
    routes: ["route_id,agency_id,route_type", "gondola,1,1300", "chair,3,1304", "unknown,2,1300", "bus,1,700"],
    trips: ["route_id,trip_id", "gondola,g1", "gondola,g2", "chair,c1", "unknown,u1", "bus,b1"],
    stops: ["stop_id,didok", "s:1,8500001", "s:2,8500002", "s:3,8500003", "s:4,8500004"],
    stop_times: ["trip_id,stop_id", "g1,s:1", "g2,s:1", "c1,s:1", "c1,s:2", "u1,s:3", "b1,s:4"],
  };
  for (const [name, lines] of Object.entries(files)) {
    writeFileSync(join(dir, `${name}.txt`), lines.join("\n"));
  }
});

afterAll(() => {
  rmSync(dir, { recursive: true });
});

it("has the website of the company with the most lift trips at a stop, without sbb.ch and buses", async () => {
  expect([...(await readLiftOperators(dir))]).toEqual([
    ["8500001", "https://lift.ch/"],
    ["8500002", "https://other.ch/"],
  ]);
});
