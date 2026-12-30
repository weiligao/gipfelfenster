// Generates the link preview image of each language from the brand (scripts/brand.mjs),
// 1200×630 landscape (WhatsApp, Signal, LinkedIn, X and others): public/og-image-<language>.png.
// The layout echoes the app header: night field, the header's mountain ridges on the
// right, the mark and left-aligned text. Like UtoTouren's scripts/generate-og-image.mjs.
// Run with: npm run generate-og-image

import { dirname, resolve } from "path";
import sharp from "sharp";
import { fileURLToPath } from "url";
import { getMessages } from "../src/lib/i18n/index.ts";
import { MARK_PATHS, NIGHT } from "./brand.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));

const W = 1200;
const H = 630;
const FONT = "'Helvetica Neue', Arial, sans-serif";
const NIGHT_MUTED = "#c3ccd9";
/** The line above the site's tagline, per language. */
const TOPICS = {
  de: "Bergtouren in der Schweiz:",
  fr: "Courses de montagne en Suisse\u00a0:",
  it: "Gite di montagna in Svizzera:",
  en: "Mountain tours in Switzerland:",
};

/** The header's ridges (src/app/components/MountainRidges.tsx), with "var(--color-sun)" resolved
 * and a smaller glow that fades out within the drawing. Update both together. */
const RIDGES = `<defs><radialGradient id="alpenglow" cx="340" cy="110" r="170" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#f5a524" stop-opacity="0.3" />
            <stop offset="1" stop-color="#f5a524" stop-opacity="0" />
          </radialGradient>
        </defs>
        <rect x="-1200" y="-60" width="1800" height="180" fill="url(#alpenglow)" />
        <path
          fill="#34507a"
          d="M-1200 120V78l60-14 50 10 60-26 40 14 50-18 40 34 60-14 50 10 60-26 40 14 50-18 40 34 60-14 50 10 60-26 40 14 50-18 40 34 60-14 50 10 60-26 40 14 50-18 40 26 40-15 30 7 40-32 25 12 25-20 30 23 40-7 40 22 40-32 30-16 30 24 30-6 40 22 40-12 40 18 40-12 40 9v65Z"
        />
        <path
          fill="#e8eef5"
          fill-opacity="0.55"
          d="M328 18.4 340 12l10 8-5-2-5 4-6-4ZM150 30l10-8 8 6-5-1.5-5 2.5-4-2ZM102 36.4l8-6.4 8 3.8-5-.8-5 2Z"
        />
        <path
          fill="#233a5c"
          d="M-1200 120V92l70-10 60 8 80-18 50 12 40 8 70-10 60 8 80-18 50 12 40 8 70-10 60 8 80-18 50 12 40 8 70-10 60 8 80-18 50 12 40 6 50-12 40 8 50-22 40 16 40-10 40 14 40-18 30 8 50-16 40 18 50-8 50 14 40-10 40 8v40Z"
        />
        <path
          fill="#0e1828"
          d="M-1200 120v-14l80-6 100 8 120-2 80-6 100 8 120-2 80-6 100 8 120-2 80-6 100 8 120-4 60-6 60 8 80-12 60 8 80-10 80 12 80-8 60 6 40-4v22Z"
        />
      `;

const image = (topic, tagline) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs>
    <linearGradient id="fade" x1="0" x2="1">
      <stop offset="0" stop-color="#fff" stop-opacity="0"/>
      <stop offset="0.55" stop-color="#fff" stop-opacity="1"/>
    </linearGradient>
    <mask id="m"><rect width="${W}" height="${H}" fill="url(#fade)"/></mask>
  </defs>
  <rect width="${W}" height="${H}" fill="${NIGHT}"/>
  <g mask="url(#m)">
    <svg x="0" y="${H - 240}" width="${W}" height="240" viewBox="-300 -60 900 180">${RIDGES}</svg>
  </g>
  <g transform="translate(84,70) scale(4.4)">${MARK_PATHS}</g>
  <text x="84" y="295" font-family="${FONT}" font-size="104" font-weight="700" fill="#fff" letter-spacing="-2">Gipfelfenster</text>
  <text x="88" y="360" font-family="${FONT}" font-size="34" fill="${NIGHT_MUTED}">${topic}</text>
  <text x="88" y="406" font-family="${FONT}" font-size="34" fill="${NIGHT_MUTED}">${tagline}</text>
</svg>`;

for (const [locale, topic] of Object.entries(TOPICS)) {
  const outPath = resolve(__dirname, `../public/og-image-${locale}.png`);
  await sharp(Buffer.from(image(topic, getMessages(locale).header.tagline)))
    .png()
    .toFile(outPath);
  // eslint-disable-next-line no-console
  console.log(`Written: ${outPath}`);
}
