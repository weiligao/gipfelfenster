import "server-only";
import { Readable } from "node:stream";
import { createInflateRaw } from "node:zlib";
import { readLines, readWalkable } from "@/lib/sources/swisstlm3d/ways";
import type { Line } from "@/lib/walks/network";
import { getWithRetry, type GetOptions } from "@/server/sources/http";

/** swisstopo publishes an edition a year, each at its own address. */
export const EDITION = "2026-02";
const URL = `https://data.geo.admin.ch/ch.swisstopo.swisstlm3d/swisstlm3d_${EDITION}/swisstlm3d_${EDITION}_2056_5728.shp.zip`;
const USER_AGENT = "Gipfelfenster travel times pipeline (+https://github.com/weiligao/gipfelfenster)";
/** Bytes per request: a failed one is only this much to load again. */
const PIECE = 32 * 1024 * 1024;
/** The end of the ZIP file with the list of its files, which is far shorter. */
const TAIL = 1024 * 1024;

type Options = Pick<GetOptions, "fetch" | "sleep">;

async function range(value: string, options: Options): Promise<{ bytes: Buffer; total: number }> {
  const response = await getWithRetry(URL, {
    ...options,
    userAgent: USER_AGENT,
    headers: { range: `bytes=${value}` },
  });
  if (response?.status !== 206) {
    throw new Error(`No part of ${URL}: ${response?.status ?? 404}`);
  }
  return {
    bytes: Buffer.from(await response.arrayBuffer()),
    total: Number(response.headers.get("content-range")?.split("/")[1]),
  };
}

interface Entry {
  offset: number;
  size: number;
}

/** Where the ZIP file's files are, by name, from the list at its end. */
async function listFiles(options: Options): Promise<Map<string, Entry>> {
  const { bytes, total } = await range(`-${TAIL}`, options);
  const end = bytes.lastIndexOf("PK\x05\x06");
  if (end < 0) {
    throw new Error(`${URL} isn't a ZIP file`);
  }
  const files = new Map<string, Entry>();
  let at = bytes.readUInt32LE(end + 16) - (total - bytes.length);
  for (let i = bytes.readUInt16LE(end + 10); i > 0; i--) {
    const nameLength = bytes.readUInt16LE(at + 28);
    files.set(bytes.toString("latin1", at + 46, at + 46 + nameLength), {
      size: bytes.readUInt32LE(at + 20),
      offset: bytes.readUInt32LE(at + 42),
    });
    at += 46 + nameLength + bytes.readUInt16LE(at + 30) + bytes.readUInt16LE(at + 32);
  }
  return files;
}

async function* pieces({ offset, size }: Entry, options: Options): AsyncGenerator<Buffer> {
  // The file's own header repeats its name and is as long as it says.
  const { bytes: header } = await range(`${offset}-${offset + 29}`, options);
  const start = offset + 30 + header.readUInt16LE(26) + header.readUInt16LE(28);
  for (let from = start; from < start + size; from += PIECE) {
    yield (await range(`${from}-${Math.min(from + PIECE, start + size) - 1}`, options)).bytes;
  }
}

/** Every road and path one can walk along: 517 MB of the 3.6 GB, without the buildings, forests and so on. */
export async function* readWays(options: Options = {}): AsyncGenerator<Line, void, undefined> {
  const files = await listFiles(options);
  const open = (extension: string): AsyncIterable<Uint8Array> => {
    const entry = [...files].find(([name]) => name.endsWith(`TLM_STRASSE.${extension}`))?.[1];
    if (!entry) {
      throw new Error(`No roads (${extension}) in ${URL}`);
    }
    const inflate = createInflateRaw();
    const source = Readable.from(pieces(entry, options));
    source.on("error", (err) => inflate.destroy(err));
    return source.pipe(inflate);
  };
  const walkable = await readWalkable(open("dbf"));
  yield* readLines(open("shp"), walkable);
}
