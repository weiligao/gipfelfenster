/**
 * The Gipfelfenster mark: two snowy peaks with the sun in the notch between them.
 * Same shapes as src/app/icon.svg and public/logo.svg (scripts/brand.mjs).
 * Decorative: always placed next to the "Gipfelfenster" name.
 */
export function LogoMark({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 32 32" className={`shrink-0 ${className}`}>
      <rect width="32" height="32" rx="7" className="fill-night" />
      <circle cx="16.5" cy="12.5" r="5.5" className="fill-sun" />
      <path d="M2.5 27L10.5 6L16.5 17L22 9.5L29.5 27Z" fill="#fff" />
    </svg>
  );
}
