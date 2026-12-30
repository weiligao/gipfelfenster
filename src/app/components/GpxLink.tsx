import type { Messages } from "@/lib/i18n";

/** Downloads a route for a map app or watch: an icon the size of those beside it, with the format in it. */
export function GpxLink({ href, messages }: { href: string; messages: Messages }) {
  return (
    <a
      href={href}
      download
      aria-label={messages.tourPage.gpx}
      title={messages.tourPage.gpx}
      className="inline-flex size-11 items-center justify-center rounded-md border border-rock-300 bg-surface text-rock-700 hover:bg-rock-100 sm:size-9"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-7 w-7 shrink-0"
      >
        <path d="M12 3.5V11m-3.5-3.5L12 11l3.5-3.5" />
        <text x="12" y="20.5" textAnchor="middle" fill="currentColor" stroke="none" className="text-[8.5px] font-bold">
          GPX
        </text>
      </svg>
    </a>
  );
}
