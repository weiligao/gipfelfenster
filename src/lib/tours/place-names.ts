/**
 * Whether two names are the same place's, in one place for every rule that asks, roughly from strict to loose. How near and how
 * high the places have to be is the caller's (`named-places.ts`).
 *
 * 1. `sameName`: they share a part, letter by letter: «Hohtürli» and «Hohtürli / Dündepass». For places up to a
 *    kilometer apart.
 * 2. `isSpelling`: whole names that differ only in accents, punctuation, the club or parentheses: «Rauflihorn (BE)» and
 *    «Rauflihorn», but not «Dents de Bertol, Südgipfel» and «Dents de Bertol». For a tour's target, whose elevation is known.
 * 3. `mayMean`: the same of parts: «Elm» and «Elm, Station». For a name in a title, which can be short for a place.
 * 4. `alike`: also misspelled, or one part of the other: «Rothore» and «Rothorn». Only for places next to each other.
 *
 * `isNamedIn` looks for a place's name in a whole title.
 */

export interface Named {
  name: string;
  /** Its names in other languages, and other official ones: «Ofenpass» for the Pass dal Fuorn. */
  otherNames?: readonly string[];
}

export const namesOf = ({ name, otherNames = [] }: Named) => [name, ...otherNames];

/** What stands between the parts of a name: «Hohtürli / Dündepass», «Elm, Station», «Arosa (Mittelstation)». */
export const BETWEEN_PARTS = /[/,()]| [–-] /;

const partsOf = (name: string) =>
  name
    .toLowerCase()
    .split(BETWEEN_PARTS)
    .map((part) => part.trim())
    .filter((part) => part !== "");

/** Whether two places share a name or a part of one, letter by letter. */
export function sameName(a: Named, b: Named): boolean {
  const others = namesOf(b).flatMap(partsOf);
  return namesOf(a)
    .flatMap(partsOf)
    .some((part) => others.includes(part));
}

/** Whether a title has one of the names of a place in it, as whole words. */
export function isNamedIn(title: string, place: { name: string }): boolean {
  const words = (text: string) =>
    ` ${text
      .toLowerCase()
      .split(/[^\p{L}\d]+/u)
      .join(" ")} `;
  return partsOf(place.name).some((part) => words(title).includes(words(part)));
}

/** Without accents, punctuation and the club: «Britanniahütte SAC» is «britanniahutte». */
const lettersOf = (name: string) =>
  name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\b(sac|cas)\b/g, "")
    .replace(/[^a-z]/g, "");

const withoutParentheses = (name: string) => name.replace(/\(.*?\)/g, "");

/** Whether two whole names are spellings of one; of «Rauflihore / Rauflihorn (BE)», each of both. */
export function isSpelling(a: string, b: string): boolean {
  const spellings = (name: string) =>
    withoutParentheses(name)
      .split("/")
      .map(lettersOf)
      .filter((letters) => letters !== "");
  const others = spellings(b);
  return spellings(a).some((spelling) => others.includes(spelling));
}

/** The spellings of a name and of its parts, without those too short to tell a place. */
const partSpellings = (name: string) =>
  [name, withoutParentheses(name), ...partsOf(name)].map(lettersOf).filter(({ length }) => length > 2);

/** Whether a title may mean a place by a name: one of its parts is a spelling of the name or of a part of it. */
export function mayMean(name: string, place: { name: string }): boolean {
  const others = partSpellings(place.name);
  return partSpellings(name).some((spelling) => others.includes(spelling));
}

/** How many letters have to change to turn one word into the other. */
export function lettersApart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const changed = (row[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1);
      next.push(Math.min(changed, (row[j] ?? 0) + 1, (next[j - 1] ?? 0) + 1));
    }
    row = next;
  }
  return row[b.length] ?? 0;
}

/** The share of letters two names may differ by and still be one: «Rothore» and «Rothorn», «Cabane des Dix» with its «CAS». */
export const SPELLING = 0.3;

/** Whether two places' names are about the same, or one is part of the other. */
export function alike(a: Named, b: Named): boolean {
  const spellings = (place: Named) => namesOf(place).flatMap(partSpellings);
  return spellings(a).some((one) =>
    spellings(b).some(
      (other) =>
        one.includes(other) ||
        other.includes(one) ||
        lettersApart(one, other) <= SPELLING * Math.max(one.length, other.length),
    ),
  );
}

/**
 * The one of a place's names that a source uses, however spelled, else the official one. Only for what belongs to one
 * tour: a waypoint that several tours share has one name for all, the official one.
 */
export function nameFor(place: Named, source: { name: string }): string {
  const names = namesOf(place);
  return (
    names.find((name) => sameName({ name }, source)) ?? names.find((name) => alike({ name }, source)) ?? place.name
  );
}
