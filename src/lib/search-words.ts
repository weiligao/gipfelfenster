/** Comparing what someone types with names, ignoring case, accents and punctuation. */

/** Lowercase, without accents: "Zürich HB" is "zurich hb". */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export const wordsOf = (text: string) =>
  fold(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
