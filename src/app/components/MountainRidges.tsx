/**
 * Decorative backdrop for the header band: three alpine ridgelines with snowy peaks
 * against a faint alpenglow, darker towards the front. The summit with the glow keeps its
 * distance to the links at the right edge of the content, so they never cover it; on phones
 * it stands small in the bottom right corner, below them.
 */
export function MountainRidges({ className = "" }: { className?: string }) {
  // The view box ends at the summit (x = 340), which `right` places; the ridges go on beyond
  // it, far enough for any screen. The box's mask fades them out to the left.
  return (
    <div aria-hidden="true" className={`overflow-hidden ${className}`}>
      <svg
        viewBox="-1200 0 1540 120"
        className="absolute right-7 bottom-0 h-1/2 w-auto max-w-none overflow-visible sm:right-[calc(max(0px,(100%-80rem)/2)+17rem)] sm:h-full"
      >
        <defs>
          <radialGradient id="alpenglow" cx="340" cy="110" r="240" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="var(--color-sun)" stopOpacity="0.3" />
            <stop offset="1" stopColor="var(--color-sun)" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect x="100" y="-130" width="480" height="250" fill="url(#alpenglow)" />
        <path
          fill="#34507a"
          d="M-1200 120V78l60-14 50 10 60-26 40 14 50-18 40 34 60-14 50 10 60-26 40 14 50-18 40 34 60-14 50 10 60-26 40 14 50-18 40 34 60-14 50 10 60-26 40 14 50-18 40 26 40-15 30 7 40-32 25 12 25-20 30 23 40-7 40 22 40-32 30-16 30 24 30-6 40 22 40-12 40 18 40-12 40 9 60 18 60-14 50 10 60-26 40 14 50-18 40 34 60-14 50 10 60-26 40 14 50-18 40 34 60-14 50 10 60-26 40 14 50-18 40 34 60-14 50 10 60-26 40 14 50-18 40 34 60-14 50 10 60-26 40 14 50-18 40 34 60-14 50 10 60-26 40 14 50-18 40 34V120Z"
        />
        <path
          fill="#e8eef5"
          fillOpacity="0.55"
          d="M328 18.4 340 12l10 8-5-2-5 4-6-4ZM150 30l10-8 8 6-5-1.5-5 2.5-4-2ZM102 36.4l8-6.4 8 3.8-5-.8-5 2Z"
        />
        <path
          fill="#233a5c"
          d="M-1200 120V92l70-10 60 8 80-18 50 12 40 8 70-10 60 8 80-18 50 12 40 8 70-10 60 8 80-18 50 12 40 8 70-10 60 8 80-18 50 12 40 6 50-12 40 8 50-22 40 16 40-10 40 14 40-18 30 8 50-16 40 18 50-8 50 14 40-10 40 8 50 10 70-10 60 8 80-18 50 12 40 8 70-10 60 8 80-18 50 12 40 8 70-10 60 8 80-18 50 12 40 8 70-10 60 8 80-18 50 12 40 8 70-10 60 8 80-18 50 12 40 8 70-10 60 8 80-18 50 12 40 8V120Z"
        />
        <path
          fill="#0e1828"
          d="M-1200 120v-14l80-6 100 8 120-2 80-6 100 8 120-2 80-6 100 8 120-2 80-6 100 8 120-4 60-6 60 8 80-12 60 8 80-10 80 12 80-8 60 6 40-4 60 6 80-6 100 8 120-2 80-6 100 8 120-2 80-6 100 8 120-2 80-6 100 8 120-2 80-6 100 8 120-2 80-6 100 8 120-2V120Z"
        />
      </svg>
    </div>
  );
}
