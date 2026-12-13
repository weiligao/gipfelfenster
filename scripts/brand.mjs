// Shared brand shapes and colours for the icon and preview image generators
// (scripts/generate-icons.mjs, scripts/generate-og-image.mjs).
// The app uses the same values: src/app/globals.css (colours) and
// src/app/components/LogoMark.tsx (mark).

export const NIGHT = "#15233a";
const SNOW = "#ffffff";
const SUN = "#f5a524";

/**
 * The mark in a 32×32 grid: two snowy peaks with the sun in the notch between
 * them: a window in the ridge, and a window in the weather.
 */
export const MARK_PATHS = `<circle cx="16.5" cy="12.5" r="5.5" fill="${SUN}"/><path d="M2.5 27L10.5 6L16.5 17L22 9.5L29.5 27Z" fill="${SNOW}"/>`;

/** The square app icon: the mark on a night field. `radius` is in the 32-unit grid. */
export function iconSvg({ size, radius = 7 }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="${radius}" fill="${NIGHT}"/>
  ${MARK_PATHS}
</svg>
`;
}
