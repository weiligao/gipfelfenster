import "server-only";
import { crc32, deflateSync } from "node:zlib";
import { MAP_GRID } from "@/lib/weather/maps";

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function chunk(type: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const framed = Buffer.alloc(body.length + 8);
  framed.writeUInt32BE(data.length, 0);
  body.copy(framed, 4);
  framed.writeUInt32BE(crc32(body), body.length + 4);
  return framed;
}

/**
 * A weather map (`ClassMap`) as a PNG with a palette, 4 bits a pixel: class 0 is see-through, class n has the n-th
 * color. A few KB each.
 */
export function classPng(classes: Uint8Array, colors: readonly string[]): Buffer {
  const { width, height } = MAP_GRID;
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  // 4 bits a pixel, color type 3 (palette); the rest is 0.
  header.set([4, 3], 8);
  // The see-through class has the first color too: the browser blends neighboring pixels.
  const palette = Buffer.from([colors[0], ...colors].map((color = "#000000") => color.slice(1)).join(""), "hex");
  // Each row starts with its filter: none.
  const stride = 1 + Math.ceil(width / 2);
  const rows = Buffer.alloc(stride * height);
  classes.forEach((value, i) => {
    const x = i % width;
    const at = Math.floor(i / width) * stride + 1 + (x >> 1);
    rows[at] = (rows[at] ?? 0) | (x % 2 === 0 ? value << 4 : value);
  });
  return Buffer.concat([
    SIGNATURE,
    chunk("IHDR", header),
    chunk("PLTE", palette),
    chunk("tRNS", Buffer.from([0])),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
