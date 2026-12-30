// Button and message styles shared by the sign-in and account pages.

const button =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md px-4 py-2 text-sm font-medium disabled:cursor-default disabled:opacity-60";

export const primaryButton = `${button} bg-accent text-white hover:bg-accent-strong`;

export const secondaryButton = `${button} border border-rock-300 bg-surface text-rock-800 hover:bg-rock-100`;

export const dangerButton = `${button} border border-poor bg-surface text-poor hover:bg-rock-100`;

export const errorBox = "rounded-md border border-poor bg-surface px-4 py-3 text-sm text-rock-800";

export const noteBox = "rounded-md border border-glacier-200 bg-glacier-50 px-4 py-3 text-sm text-glacier-900";
