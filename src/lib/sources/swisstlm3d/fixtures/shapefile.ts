/** Small shapefiles laid out like swissTLM3D's roads, for tests. */

export interface Way {
  type: string;
  restriction?: string;
  points: readonly (readonly [east: number, north: number, elevation: number])[];
}

const FIELDS = [
  ["UUID", 38],
  ["OBJEKTART", 50],
  ["VERKEHRSBE", 50],
] as const;

export function dbf(ways: readonly Way[]): Buffer {
  const header = Buffer.alloc(32 + FIELDS.length * 32 + 1);
  const rowLength = 1 + FIELDS.reduce((sum, [, length]) => sum + length, 0);
  header.writeUInt32LE(ways.length, 4);
  header.writeUInt16LE(header.length, 8);
  header.writeUInt16LE(rowLength, 10);
  for (const [i, [name, length]] of FIELDS.entries()) {
    header.write(name, 32 + i * 32, "latin1");
    header.writeUInt8(length, 32 + i * 32 + 16);
  }
  header.writeUInt8(0x0d, header.length - 1);
  const rows = ways.map(({ type, restriction = "Keine" }, i) => {
    const values = [String(i), type, restriction];
    return ` ${FIELDS.map(([, length], field) => (values[field] ?? "").padEnd(length)).join("")}`;
  });
  return Buffer.concat([header, Buffer.from(rows.join(""), "latin1")]);
}

export function shp(ways: readonly Way[], parts = 1): Buffer {
  const records = ways.map(({ points }, i) => {
    const record = Buffer.alloc(8 + 44 + 4 * parts + points.length * 24 + 16);
    record.writeInt32BE(i + 1, 0);
    record.writeInt32BE((record.length - 8) / 2, 4);
    record.writeInt32LE(13, 8);
    record.writeInt32LE(parts, 44);
    record.writeInt32LE(points.length, 48);
    const start = 52 + 4 * parts;
    for (const [j, [east, north, elevation]] of points.entries()) {
      record.writeDoubleLE(east, start + j * 16);
      record.writeDoubleLE(north, start + j * 16 + 8);
      record.writeDoubleLE(elevation, start + points.length * 16 + 16 + j * 8);
    }
    return record;
  });
  return Buffer.concat([Buffer.alloc(100), ...records]);
}
