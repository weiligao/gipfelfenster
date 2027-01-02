// Button and message styles the pages share.

// Lower where a mouse is used than for a finger.
const button =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md px-4 py-2 text-sm font-medium disabled:cursor-default disabled:opacity-60 pointer-fine:min-h-9 pointer-fine:px-3 pointer-fine:py-1.5";

export const primaryButton = `${button} bg-accent text-white hover:bg-accent-strong`;
export const secondaryButton = `${button} border border-rock-300 bg-surface text-rock-800 hover:bg-rock-100`;
/** For what takes something away. Its label says so too, never the color alone. */
export const dangerButton = `${button} border border-rock-300 bg-surface text-alert hover:border-alert hover:bg-rock-100`;
/** The same, where it is the last click before it happens. */
export const finalDangerButton = `${button} bg-alert text-surface hover:opacity-90`;

export const errorBox = "rounded-md border border-alert bg-surface px-4 py-3 text-sm text-alert";
export const noteBox = "rounded-md border border-glacier-200 bg-glacier-50 px-4 py-3 text-sm text-glacier-900";
