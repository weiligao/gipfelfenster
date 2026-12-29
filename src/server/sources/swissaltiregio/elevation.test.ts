import { fromArrayBuffer, writeArrayBuffer } from "geotiff";
import { afterEach, expect, it, vi } from "vitest";
import { readElevations } from "./elevation";

const [WEST, NORTH, SIZE] = [2_600_000, 1_200_000, 300];
const NO_DATA = -9999;

/** A slope of 300 × 300 cells, so in four blocks: a meter up per cell to the east, two per cell to the south. */
function slope(): ArrayBuffer {
  const values = Float32Array.from({ length: SIZE * SIZE }, (_, i) => 1000 + (i % SIZE) + 2 * Math.floor(i / SIZE));
  values[10 * SIZE + 10] = NO_DATA;
  return writeArrayBuffer(values, {
    width: SIZE,
    height: SIZE,
    // Without it, the writer takes the origin for the North Pole.
    ProjectedCSTypeGeoKey: 2056,
    ModelPixelScale: [10, 10, 0],
    ModelTiepoint: [0, 0, 0, WEST, NORTH, 0],
    GDAL_NODATA: String(NO_DATA),
  });
}
/** The place `column` and `row` cells from the first cell's center. */
const at = (column: number, row: number) => [WEST + 5 + 10 * column, NORTH - 5 - 10 * row] as const;
const elevationsAt = (...places: (readonly [number, number])[]) =>
  readElevations(places, () => fromArrayBuffer(slope()));

afterEach(() => {
  vi.unstubAllGlobals();
});

it("interpolates between the four cells around a place, also across blocks", async () => {
  const [center, between, across] = await elevationsAt(at(20, 30), at(20.5, 30.25), at(255.5, 255.5));
  expect(center).toBeCloseTo(1080);
  expect(between).toBeCloseTo(1081);
  expect(across).toBeCloseTo(1766.5);
});

it("has none outside the model and where a cell around has no value", async () => {
  expect(await elevationsAt(at(-1, 5), at(5, 299.5), at(10.5, 10.5), at(12, 12))).toEqual([null, null, null, 1036]);
});

it("reads only parts of swisstopo's file", async () => {
  const file = slope();
  const fetchMock = vi.fn((_url: string, { headers }: { headers: Record<string, string> }) => {
    const [from = 0, to = 0] = (headers.range ?? "").replace("bytes=", "").split("-").map(Number);
    const data = file.slice(from, to + 1);
    const range = `bytes ${from}-${from + data.byteLength - 1}/${file.byteLength}`;
    return Promise.resolve(new Response(data, { status: 206, headers: { "content-range": range } }));
  });
  vi.stubGlobal("fetch", fetchMock);
  expect(await readElevations([at(20, 30)])).toEqual([1080]);
  expect(fetchMock.mock.calls[0]?.[0]).toContain("swissaltiregio_2056_5728.tif");
});
