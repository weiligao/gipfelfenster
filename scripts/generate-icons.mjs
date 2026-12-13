// Generates the app icons from the brand mark (scripts/brand.mjs):
//   src/app/icon.svg       — favicon for modern browsers (Next.js serves it as <link rel="icon">)
//   src/app/apple-icon.png — 180×180, full-bleed (iOS rounds the corners itself)
//   public/icon-512.png    — 512×512 for Android / PWA, referenced by manifest.ts
//   public/favicon.ico     — 16, 32 and 48 px, for browsers and tools that only ask for /favicon.ico
//   public/logo.svg        — 96 px logo for the README
// Run with: npm run generate-icons

import { writeFileSync } from "fs";
import { dirname, resolve } from "path";
import sharp from "sharp";
import { fileURLToPath } from "url";
import { iconSvg } from "./brand.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const out = (path) => resolve(__dirname, "..", path);

function write(path, data) {
  writeFileSync(out(path), data);
  // eslint-disable-next-line no-console
  console.log(`Written: ${path}`);
}

const png = (size, radius) =>
  sharp(Buffer.from(iconSvg({ size, radius })))
    .png()
    .toBuffer();

/** Packs PNG images into an .ico file (PNG-compressed entries, supported by all current browsers). */
function ico(images) {
  const header = Buffer.alloc(6 + images.length * 16);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, i) => {
    const entry = 6 + i * 16;
    header.writeUInt8(size >= 256 ? 0 : size, entry); // width
    header.writeUInt8(size >= 256 ? 0 : size, entry + 1); // height
    header.writeUInt8(0, entry + 2); // palette size
    header.writeUInt8(0, entry + 3); // reserved
    header.writeUInt16LE(1, entry + 4); // colour planes
    header.writeUInt16LE(32, entry + 6); // bits per pixel
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map(({ data }) => data)]);
}

try {
  write("src/app/icon.svg", iconSvg({ size: 32 }).replace(/ width="32" height="32"/, ""));
  write("public/logo.svg", iconSvg({ size: 96 }));
  write("src/app/apple-icon.png", await png(180, 0));
  write("public/icon-512.png", await png(512));
  const small = await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await png(size) })));
  write("public/favicon.ico", ico(small));
} catch (err) {
  // eslint-disable-next-line no-console
  console.error("Failed to generate icons:", err.message);
  process.exit(1);
}
