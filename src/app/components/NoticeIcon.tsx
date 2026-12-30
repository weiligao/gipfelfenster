export type NoticeKind = "closure" | "firing";

const PATHS: Record<NoticeKind, { lines: string; fill: string }> = {
  // A barrier with a striped board.
  closure: {
    lines: "M2 5.5h20v8H2ZM6 13.5V21M18 13.5V21",
    fill: "M6 5.5h4.5l-4 8H2ZM15 5.5h4.5l-4 8H11Z",
  },
  // Crosshairs.
  firing: {
    lines: "M12 4.5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15ZM12 1.5V8M12 16v6.5M1.5 12H8M16 12h6.5",
    fill: "M12 10.25a1.75 1.75 0 1 1 0 3.5 1.75 1.75 0 0 1 0-3.5Z",
  },
};

/** A notice's sign, named by the text next to it. In the text's color, and no triangle, circle or octagon with a mark: those are ratings. */
export function NoticeIcon({ kind, className = "h-5 w-5" }: { kind: NoticeKind; className?: string }) {
  const { lines, fill } = PATHS[kind];
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`shrink-0 text-rock-800 ${className}`}>
      <path d={lines} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <path d={fill} fill="currentColor" />
    </svg>
  );
}
