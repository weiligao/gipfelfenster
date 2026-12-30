import { crc32, deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { dbf, shp, type Way } from "@/lib/sources/swisstlm3d/fixtures/shapefile";
import { readWays } from "./client";

const WAYS: Way[] = ["Autobahn", "1m Weg", "2m Weg"].map((type, i) => ({
  type,
  points: [
    [2_600_000 + i, 1_200_000, 500],
    [2_600_000 + i, 1_200_100, 510],
  ],
}));

function zip(files: Record<string, Buffer>): Buffer {
  const locals: Buffer[] = [];
  const list: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = deflateRawSync(content);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc32(content), 14);
    local.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(offset, 42);
    locals.push(local, Buffer.from(name), data);
    list.push(entry, Buffer.from(name));
    offset += 30 + name.length + data.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...list, end]);
}

/** Answers range requests for `file`. */
const serve =
  (file: Buffer): typeof fetch =>
  (_, init) => {
    const [, from = "", to = ""] = /^bytes=(\d*)-(\d+)$/.exec(new Headers(init?.headers).get("range") ?? "") ?? [];
    const start = from === "" ? Math.max(file.length - Number(to), 0) : Number(from);
    const bytes = file.subarray(start, from === "" ? undefined : Number(to) + 1);
    return Promise.resolve(
      new Response(new Uint8Array(bytes), {
        status: 206,
        headers: { "content-range": `bytes ${start}-${start + bytes.length - 1}/${file.length}` },
      }),
    );
  };

const collect = async (fetchFn: typeof fetch) => {
  const lines = [];
  for await (const line of readWays({ fetch: fetchFn, sleep: () => Promise.resolve() })) {
    lines.push(line[0]);
  }
  return lines;
};

describe("readWays", () => {
  it("reads the roads out of the ZIP file by ranges", async () => {
    const file = zip({
      "TLM_BAUTEN\\swissTLM3D_TLM_MAUER.shp": Buffer.from("walls"),
      "TLM_STRASSEN\\swissTLM3D_TLM_STRASSE.dbf": dbf(WAYS),
      "TLM_STRASSEN\\swissTLM3D_TLM_STRASSE.shp": shp(WAYS),
    });
    expect(await collect(serve(file))).toEqual([2_600_001, 2_600_002]);
  });

  it("fails without the roads, without ranges and on another file", async () => {
    await expect(collect(serve(zip({ "a.shp": Buffer.from("a") })))).rejects.toThrow("No roads (dbf)");
    await expect(collect(serve(Buffer.from("not a zip")))).rejects.toThrow("isn't a ZIP file");
    await expect(collect(() => Promise.resolve(new Response("whole file")))).rejects.toThrow("200");
  });

  it("passes on a failure in the middle of a file", async () => {
    const file = zip({ "TLM_STRASSE.dbf": dbf(WAYS), "TLM_STRASSE.shp": shp(WAYS) });
    let requests = 0;
    const failing: typeof fetch = (url, init) =>
      ++requests > 2 ? Promise.reject(new Error("connection lost")) : serve(file)(url, init);
    await expect(collect(failing)).rejects.toThrow("connection lost");
  });
});
