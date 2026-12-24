/** For tests: a GeoPackage geometry as ASTRA's and swisstopo's files have it: a MultiLineString Z in LV95, one array of vertices per part. */
export function lineBlob(...parts: [east: number, north: number, elevationM: number][][]): Uint8Array {
  const blob = new DataView(new ArrayBuffer(17 + parts.reduce((bytes, part) => bytes + 9 + part.length * 24, 0)));
  let at = 0;
  const byte = (value: number) => blob.setUint8(at++, value);
  const int = (value: number) => {
    blob.setUint32(at, value, true);
    at += 4;
  };
  [0x47, 0x50, 0, 1].forEach(byte);
  int(2056);
  const header = (type: number, count: number) => {
    byte(1);
    int(type);
    int(count);
  };
  header(1005, parts.length);
  for (const part of parts) {
    header(1002, part.length);
    for (const value of part.flat()) {
      blob.setFloat64(at, value, true);
      at += 8;
    }
  }
  return new Uint8Array(blob.buffer);
}
