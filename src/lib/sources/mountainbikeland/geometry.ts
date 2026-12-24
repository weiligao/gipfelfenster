import { lv95ToLonLat } from "../../geo";
import type { LinePoint } from "../../tours/line";

/** WKB geometry types, with elevations (ISO: 1000 more than without). */
const LINE_STRING_Z = 1002;
const MULTI_LINE_STRING_Z = 1005;
/** Bytes of the GeoPackage header's bounding box, by its code in the flags. */
const ENVELOPE_BYTES = [0, 32, 48, 48, 64];

/**
 * Reads a GeoPackage geometry blob (a header, then WKB) that holds a line with elevations in LV95
 * (EPSG:2056): a MultiLineString Z, its parts joined in order, as they are in the data. Throws on
 * anything else, so a change of the data's format fails the import.
 */
export function readLine(blob: Uint8Array): LinePoint[] {
  const view = new DataView(blob.buffer, blob.byteOffset, blob.byteLength);
  if (blob[0] !== 0x47 || blob[1] !== 0x50) {
    throw new Error("Not a GeoPackage geometry");
  }
  const envelope = ENVELOPE_BYTES[((blob[3] ?? 0) >> 1) & 7];
  if (envelope === undefined) {
    throw new Error("Unknown GeoPackage envelope");
  }
  let at = 8 + envelope;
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
  const line: LinePoint[] = [];
  const parts = header(MULTI_LINE_STRING_Z);
  for (let part = 0; part < parts.count; part += 1) {
    const { littleEndian, count } = header(LINE_STRING_Z);
    for (let i = 0; i < count; i += 1, at += 24) {
      const [east, north, elevationM] = [0, 8, 16].map((offset) => view.getFloat64(at + offset, littleEndian));
      // A part starts where the one before it ends.
      if (i > 0 || part === 0) {
        line.push({ ...lv95ToLonLat([east ?? NaN, north ?? NaN]), elevationM: elevationM ?? null });
      }
    }
  }
  return line;
}
