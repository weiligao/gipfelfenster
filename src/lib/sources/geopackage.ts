import { lv95ToLonLat } from "../geo";
import type { LinePoint } from "../tours/line";

/** A vertex in LV95 (EPSG:2056), meters, with its elevation. */
export type Vertex = readonly [east: number, north: number, elevationM: number];

export const distanceM = (a: Vertex, b: Vertex) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** WKB geometry types, with elevations (ISO: 1000 more than without), except the point's. */
const POINT = 1;
const LINE_STRING_Z = 1002;
const MULTI_LINE_STRING_Z = 1005;
/** Bytes of the GeoPackage header's bounding box, by its code in the flags. */
const ENVELOPE_BYTES = [0, 32, 48, 48, 64];

/** The line of a blob as `readParts` reads it, its parts joined in order: each starts where the one before it ends. */
export function readLine(blob: Uint8Array): LinePoint[] {
  return readParts(blob).flatMap((part, i) =>
    part.slice(i === 0 ? 0 : 1).map(([east, north, elevationM]) => ({ ...lv95ToLonLat([east, north]), elevationM })),
  );
}

/** A GeoPackage geometry blob, and where the WKB after its header starts. */
function open(blob: Uint8Array) {
  const view = new DataView(blob.buffer, blob.byteOffset, blob.byteLength);
  if (blob[0] !== 0x47 || blob[1] !== 0x50) {
    throw new Error("Not a GeoPackage geometry");
  }
  const envelope = ENVELOPE_BYTES[((blob[3] ?? 0) >> 1) & 7];
  if (envelope === undefined) {
    throw new Error("Unknown GeoPackage envelope");
  }
  return { view, start: 8 + envelope };
}

/** Reads a GeoPackage geometry blob that holds a point in LV95; throws on anything else. */
export function readPoint(blob: Uint8Array): [east: number, north: number] {
  const { view, start } = open(blob);
  const littleEndian = view.getUint8(start) === 1;
  const found = view.getUint32(start + 1, littleEndian);
  if (found !== POINT) {
    throw new Error(`Expected geometry type ${POINT}, found ${found}`);
  }
  return [view.getFloat64(start + 5, littleEndian), view.getFloat64(start + 13, littleEndian)];
}

/**
 * Reads a GeoPackage geometry blob (a header, then WKB) that holds a MultiLineString Z or a LineString Z in LV95: the
 * vertices of each part. Throws on anything else, so a change of the data's format fails the import.
 */
export function readParts(blob: Uint8Array): Vertex[][] {
  const { view, start } = open(blob);
  let at = start;
  /** A geometry's byte order, type and count of parts or vertices. */
  const header = (type: number) => {
    const littleEndian = view.getUint8(at) === 1;
    const found = view.getUint32(at + 1, littleEndian);
    if (found !== type) {
      throw new Error(`Expected geometry type ${type}, found ${found}`);
    }
    const count = view.getUint32(at + 5, littleEndian);
    at += 9;
    return { littleEndian, count };
  };
  const isSingle = view.getUint32(at + 1, view.getUint8(at) === 1) === LINE_STRING_Z;
  return Array.from({ length: isSingle ? 1 : header(MULTI_LINE_STRING_Z).count }, () => {
    const { littleEndian, count } = header(LINE_STRING_Z);
    return Array.from({ length: count }, (): Vertex => {
      const value = (offset: number) => view.getFloat64(at + offset, littleEndian);
      const vertex = [value(0), value(8), value(16)] as const;
      at += 24;
      return vertex;
    });
  });
}
