/**
 * Decorative backdrop for the header band: three alpine ridgelines with snowy peaks
 * against a faint alpenglow, darker towards the front, pinned to the bottom right.
 */
export function MountainRidges({ className = "" }: { className?: string }) {
  // The drawing is wider than any header (15:1), so at the band's height it always fills
  // the box; the box's mask fades it out to the left.
  return (
    <div aria-hidden="true" className={`overflow-hidden ${className}`}>
      <svg viewBox="-1200 0 1800 120" className="absolute right-0 bottom-0 h-full w-auto max-w-none">
        <defs>
          <radialGradient id="alpenglow" cx="340" cy="110" r="240" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="var(--color-sun)" stopOpacity="0.3" />
            <stop offset="1" stopColor="var(--color-sun)" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect x="-1200" width="1800" height="120" fill="url(#alpenglow)" />
        <path
          fill="#34507a"
          d="M-1200 120V78l60-14 50 10 60-26 40 14 50-18 40 34 60-14 50 10 60-26 40 14 50-18 40 34 60-14 50 10 60-26 40 14 50-18 40 34 60-14 50 10 60-26 40 14 50-18 40 26 40-15 30 7 40-32 25 12 25-20 30 23 40-7 40 22 40-32 30-16 30 24 30-6 40 22 40-12 40 18 40-12 40 9v65Z"
        />
        <path
          fill="#e8eef5"
          fillOpacity="0.55"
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
      </svg>
    </div>
  );
}
