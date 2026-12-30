export type NoticeKind = "closure" | "firing";

/** A notice's sign, named by the text next to it. No triangle, circle or octagon with a mark: those are ratings. */
export function NoticeIcon({ kind, className = "h-5 w-5" }: { kind: NoticeKind; className?: string }) {
  const color = kind === "closure" ? "text-rock-800" : "text-firing";
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`shrink-0 ${color} ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {kind === "closure" ? (
        // A barrier with a board striped in yellow and black, in dark mode too.
        <>
          <path d="M2 5h20v9H2Z" fill="var(--color-sun)" stroke="none" />
          <path d="M6 5h4.5L6 14H2v-1ZM15 5h4.5L15 14h-4.5Z" fill="#18211f" stroke="none" />
          <path d="M2 5h20v9H2ZM6 14v7M18 14v7" />
        </>
      ) : (
        // Crosshairs.
        <>
          <path d="M12 4.5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15ZM12 1.5V8M12 16v6.5M1.5 12H8M16 12h6.5" />
          <circle cx="12" cy="12" r="1.75" fill="currentColor" stroke="none" />
        </>
      )}
    </svg>
  );
}
