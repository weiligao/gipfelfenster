import "server-only";
import {
  fromCustomClient,
  type BaseResponse,
  type BlockedSourceOptions,
  type GeoTIFF,
  type RemoteSourceOptions,
} from "geotiff";
import { getWithRetry } from "../http";

/** A place in LV95 (EPSG:2056), meters. */
type Place = readonly [east: number, north: number, ...rest: unknown[]];

/**
 * swisstopo's elevation model of Switzerland and at least 100 km around it, with a value every 10 m: a GeoTIFF of
 * 10 GB, of which only the blocks around the places are read. Its elevations are LN02, as those on the national map.
 */
const URL = "https://data.geo.admin.ch/ch.swisstopo.swissaltiregio/swissaltiregio/swissaltiregio_2056_5728.tif";
const USER_AGENT = "Gipfelfenster import (+https://github.com/weiligao/gipfelfenster)";
/** The file's own blocks have as many cells per side, so each is one request. */
const BLOCK = 256;
const PARALLEL = 6;

/** Keeps the file's list of its blocks, which would otherwise be asked again for each. */
const CACHE: RemoteSourceOptions & BlockedSourceOptions = { blockSize: 65_536, cacheSize: 1000 };

const openModel = (): Promise<GeoTIFF> =>
  fromCustomClient(
    {
      url: URL,
      async request({ headers } = {}): Promise<BaseResponse> {
        const response = await getWithRetry(URL, {
          userAgent: USER_AGENT,
          headers: Object.fromEntries(new Headers(headers)),
        });
        if (!response) {
          throw new Error(`${URL} not found`);
        }
        return {
          ok: response.ok,
          status: response.status,
          getHeader: (name) => response.headers.get(name) ?? undefined,
          getData: () => response.arrayBuffer(),
        };
      },
    },
    CACHE,
  );

/** The elevations of places, each interpolated between the four cells around it; null where the model has none. */
export async function readElevations(
  places: readonly Place[],
  open: () => Promise<GeoTIFF> = openModel,
): Promise<(number | null)[]> {
  const image = await (await open()).getImage();
  const [width, height] = [image.getWidth(), image.getHeight()];
  const [west = NaN, north = NaN] = image.getOrigin();
  const [cellM = NaN] = image.getResolution();
  const noData = image.getGDALNoData();

  /** The four cells around a place, with their shares. */
  const around = ([e, n]: Place) => {
    const [column, row] = [(e - west) / cellM - 0.5, (north - n) / cellM - 0.5];
    const [c, r] = [Math.floor(column), Math.floor(row)];
    const [x, y] = [column - c, row - r];
    return [
      { column: c, row: r, share: (1 - x) * (1 - y) },
      { column: c + 1, row: r, share: x * (1 - y) },
      { column: c, row: r + 1, share: (1 - x) * y },
      { column: c + 1, row: r + 1, share: x * y },
    ];
  };

  const elevations = new Float64Array(places.length);
  /** The places with a cell in each block; one next to its edge is in several. */
  const blocks = new Map<string, { left: number; top: number; places: Set<number> }>();
  places.forEach((place, i) => {
    for (const { column, row } of around(place)) {
      if (!(column >= 0 && row >= 0 && column < width && row < height)) {
        elevations[i] = NaN;
        return;
      }
    }
    for (const { column, row } of around(place)) {
      const [left, top] = [column - (column % BLOCK), row - (row % BLOCK)];
      const key = `${left},${top}`;
      const block = blocks.get(key) ?? { left, top, places: new Set() };
      blocks.set(key, block);
      block.places.add(i);
    }
  });

  const queue = blocks.values();
  const work = async () => {
    for (const { left, top, places: inside } of queue) {
      const [right, bottom] = [Math.min(left + BLOCK, width), Math.min(top + BLOCK, height)];
      const values = await image.readRasters({ window: [left, top, right, bottom], interleave: true });
      for (const i of inside) {
        const place = places[i];
        for (const { column, row, share } of place ? around(place) : []) {
          if (column >= left && column < right && row >= top && row < bottom) {
            const value = values[(row - top) * (right - left) + column - left] ?? NaN;
            elevations[i] = (elevations[i] ?? NaN) + share * (value === noData ? NaN : value);
          }
        }
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, work));
  return Array.from(elevations, (elevation) => (Number.isNaN(elevation) ? null : elevation));
}
