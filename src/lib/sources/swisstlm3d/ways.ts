import type { Line } from "@/lib/walks/network";

/**
 * Reads the roads and paths of swissTLM3D (`TLM_STRASSE`), a shapefile, as a stream: the table of what each one is
 * (.dbf, 2 GB) and its line with elevations (.shp, 1 GB), in the same order.
 */

/** Types of road (`OBJEKTART`) nobody walks along: motorways, ferries, private driveways. */
const NOT_ON_FOOT = new Set([
  "Autobahn",
  "Autostrasse",
  "Ausfahrt",
  "Einfahrt",
  "Raststaette",
  "Autozug",
  "Faehre",
  "Klettersteig",
  "Dienstzufahrt",
  "Zufahrt",
]);
/** Restrictions (`VERKEHRSBE`) that keep walkers out, or that take climbing. */
const CLOSED = new Set(["Gesperrt", "Gesicherte Kletterpartie", "Panzerpiste", "Rennstrecke", "Teststrecke"]);

/** Hands out a stream of bytes in the lengths asked for. */
class ByteReader {
  private readonly chunks: AsyncIterator<Uint8Array>;
  private rest: Uint8Array = new Uint8Array();

  constructor(bytes: AsyncIterable<Uint8Array>) {
    this.chunks = bytes[Symbol.asyncIterator]();
  }

  /** The next `length` bytes, or fewer at the end. */
  async read(length: number): Promise<Uint8Array> {
    if (this.rest.length < length) {
      const parts = [this.rest];
      let have = this.rest.length;
      while (have < length) {
        const next = await this.chunks.next();
        if (next.done) {
          break;
        }
        parts.push(next.value);
        have += next.value.length;
      }
      this.rest = new Uint8Array(have);
      let at = 0;
      for (const part of parts) {
        this.rest.set(part, at);
        at += part.length;
      }
    }
    const out = this.rest.subarray(0, length);
    this.rest = this.rest.subarray(length);
    return out;
  }

  /** The next `length` bytes, all of them. */
  async view(length: number): Promise<DataView> {
    const bytes = await this.read(length);
    if (bytes.length < length) {
      throw new Error("The file ends in the middle of a record");
    }
    return new DataView(bytes.buffer, bytes.byteOffset, length);
  }
}

const latin1 = new TextDecoder("latin1");
/** Records of the table read at a time. */
const ROWS = 2000;

/** Whether one can walk along each road or path, in the table's order. */
export async function readWalkable(dbf: AsyncIterable<Uint8Array>): Promise<boolean[]> {
  const reader = new ByteReader(dbf);
  const start = await reader.view(32);
  const headerLength = start.getUint16(8, true);
  const rowLength = start.getUint16(10, true);
  const header = await reader.view(headerLength - 32);
  const fields = new Map<string, { at: number; length: number }>();
  // After a byte that marks deleted rows.
  let at = 1;
  for (let i = 0; i + 32 <= header.byteLength; i += 32) {
    const name = latin1.decode(new Uint8Array(header.buffer, header.byteOffset + i, 11)).split("\0")[0] ?? "";
    const length = header.getUint8(i + 16);
    fields.set(name, { at, length });
    at += length;
  }
  const column = (name: string) => {
    const field = fields.get(name);
    if (!field) {
      throw new Error(`swissTLM3D's roads have no column ${name}`);
    }
    return (row: Uint8Array) => latin1.decode(row.subarray(field.at, field.at + field.length)).trim();
  };
  const type = column("OBJEKTART");
  const restriction = column("VERKEHRSBE");
  const walkable: boolean[] = [];
  const count = start.getUint32(4, true);
  while (walkable.length < count) {
    const rows = Math.min(ROWS, count - walkable.length);
    const { buffer, byteOffset } = await reader.view(rows * rowLength);
    for (let i = 0; i < rows; i++) {
      const row = new Uint8Array(buffer, byteOffset + i * rowLength, rowLength);
      walkable.push(!NOT_ON_FOOT.has(type(row)) && !CLOSED.has(restriction(row)));
    }
  }
  return walkable;
}

/** Shape type: a line with elevations. */
const POLYLINE_Z = 13;

/** The lines of the ways that are `walkable`. */
export async function* readLines(
  shp: AsyncIterable<Uint8Array>,
  walkable: readonly boolean[],
): AsyncGenerator<Line, void, undefined> {
  const reader = new ByteReader(shp);
  await reader.view(100);
  for (const wanted of walkable) {
    const length = (await reader.view(8)).getInt32(4) * 2;
    const record = await reader.view(length);
    if (!wanted) {
      continue;
    }
    // Every way is one line; its table row would otherwise not say which part is what.
    if (record.getInt32(0, true) !== POLYLINE_Z || record.getInt32(36, true) !== 1) {
      throw new Error("A road of swissTLM3D isn't a single line with elevations");
    }
    const points = record.getInt32(40, true);
    const line = new Float64Array(points * 3);
    for (let i = 0; i < points; i++) {
      line[i * 3] = record.getFloat64(48 + i * 16, true);
      line[i * 3 + 1] = record.getFloat64(56 + i * 16, true);
      line[i * 3 + 2] = record.getFloat64(64 + points * 16 + i * 8, true);
    }
    yield line;
  }
}
