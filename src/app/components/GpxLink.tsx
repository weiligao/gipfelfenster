import type { Messages } from "@/lib/i18n";

/** Downloads a route for a map app or watch. */
export function GpxLink({ href, messages }: { href: string; messages: Messages }) {
  return (
    <a
      href={href}
      download
      aria-label={messages.tourPage.gpx}
      title={messages.tourPage.gpx}
      className="inline-flex h-11 items-center gap-1.5 rounded-md border border-rock-300 bg-surface px-3 text-sm text-rock-700 hover:bg-rock-100 sm:h-9"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-5 w-5 shrink-0"
      >
        <path d="M12 3v12m-4-4 4 4 4-4M4 20h16" />
      </svg>
      GPX
    </a>
  );
}
