import "server-only";
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";

/** A place in LV95 (EPSG:2056), meters. */
type Place = readonly [east: number, north: number, ...rest: unknown[]];

/** From LV95 back to LV03, the model's coordinates: at most 1.6 m off, far below its grid. */
const [EAST_OFFSET, NORTH_OFFSET] = [2_000_000, 1_000_000];
const HEADER = ["ncols", "nrows", "xllcorner", "yllcorner", "cellsize", "NODATA_value"] as const;

/**
 * Reads the elevations of places from swisstopo's model DHM25, an ESRI ASCII grid of 860 MB with a line
 * per row from north to south. Read as a stream, keeping only the cells around the places; each
 * elevation is interpolated between the four around it, null where the model has none.
 */
export async function readElevations(path: string, places: readonly Place[]): Promise<(number | null)[]> {
  const lines = createInterface({ input: createReadStream(path), crlfDelay: Infinity });
  const header = new Map<string, number>();
  let cells: { column: number; row: number }[] = [];
  /** The columns needed of each row, with their values once read. */
  const rows = new Map<number, Map<number, number>>();
  let row = 0;
  for await (const line of lines) {
    if (header.size < HEADER.length) {
      const [key = "", value] = line.trim().split(/\s+/);
      if (key !== HEADER[header.size]) {
        throw new Error(`Expected ${HEADER[header.size]} in the elevation model's header, found "${key}"`);
      }
      header.set(key, Number(value));
      if (header.size === HEADER.length) {
        cells = places.map((place) => cellOf(place, header));
        for (const cell of cells) {
          for (const [r, c] of around(cell)) {
            rows.set(r, (rows.get(r) ?? new Map<number, number>()).set(c, NaN));
          }
        }
      }
      continue;
    }
    const needed = rows.get(row);
    if (needed) {
      const values = line.trim().split(" ");
      if (values.length !== header.get("ncols")) {
        throw new Error(`Row ${row} of the elevation model has ${values.length} values`);
      }
      for (const column of needed.keys()) {
        const value = Number(values[column] ?? NaN);
        needed.set(column, value === header.get("NODATA_value") ? NaN : value);
      }
    }
    row += 1;
  }
  if (row === 0 || row !== header.get("nrows")) {
    throw new Error(`The elevation model has ${row} rows instead of ${header.get("nrows")}`);
  }
  return cells.map((cell) => {
    const [a = NaN, b = NaN, c = NaN, d = NaN] = around(cell).map(([r, column]) => rows.get(r)?.get(column));
    const [x, y] = [cell.column - Math.floor(cell.column), cell.row - Math.floor(cell.row)];
    const elevation = (a * (1 - x) + b * x) * (1 - y) + (c * (1 - x) + d * x) * y;
    return Number.isNaN(elevation) ? null : elevation;
  });
}

/** Where a place lies between the centers of the cells, as fractional column and row. */
function cellOf([east, north]: Place, header: ReadonlyMap<string, number>): { column: number; row: number } {
  const value = (key: (typeof HEADER)[number]) => header.get(key) ?? NaN;
  const size = value("cellsize");
  return {
    column: (east - EAST_OFFSET - value("xllcorner")) / size - 0.5,
    row: value("nrows") - (north - NORTH_OFFSET - value("yllcorner")) / size - 0.5,
  };
}

/** The four cells around it: upper left, upper right, lower left, lower right. */
function around({ column, row }: { column: number; row: number }): [row: number, column: number][] {
  const [c, r] = [Math.floor(column), Math.floor(row)];
  return [
    [r, c],
    [r, c + 1],
    [r + 1, c],
    [r + 1, c + 1],
  ];
}
