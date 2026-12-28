/**
 * The look of a field with an icon at its end (a dropdown's chevron, the × that empties a text field). What is in
 * the field keeps the same distance to the border on both sides: `pl-2` before the text, `pr-2` after the icon.
 */
export const FIELD =
  "w-full rounded-md border border-rock-200 bg-surface py-1 pr-8 pl-2 text-sm text-rock-800 hover:border-rock-300";

/** The icon's place, over the field's `pr-8`: as wide, so a button there is large enough for a thumb. Inside the border, like the text. */
export const FIELD_END = "absolute inset-y-0 right-px flex w-8 items-center justify-end pr-2 text-rock-500";
