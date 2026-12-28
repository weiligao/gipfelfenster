import type { Messages } from "@/lib/i18n";

/** Downloads a route for a map app or watch. */
export function GpxLink({ href, messages }: { href: string; messages: Messages }) {
  return (
    <a
      href={href}
      download
      className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-rock-300 bg-surface px-2.5 py-1 text-sm text-rock-700 hover:bg-rock-100"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4 shrink-0"
      >
        <path d="M12 3v12m-4-4 4 4 4-4M4 20h16" />
      </svg>
      {messages.tourPage.gpx}
    </a>
  );
}
