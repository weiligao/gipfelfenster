import "server-only";
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { placeReader, type NameLine } from "@/lib/sources/swissnames/place";
import { NamedPlaces, type NamedPlace } from "@/lib/tours/named-places";

/**
 * Reads the summits, passes, huts and stops from swissNAMES3D's table of points (80 MB), and adds `others`: places it
 * lacks. Throws without any of its own.
 */
export async function readNamedPlaces(path: string, others: readonly NamedPlace[] = []): Promise<NamedPlaces> {
  let read: ReturnType<typeof placeReader> | null = null;
  /** A place with several names, mostly in several languages, has a line for each. */
  const places = new Map<string, NameLine[]>();
  for await (const line of createInterface({ input: createReadStream(path), crlfDelay: Infinity })) {
    if (read === null) {
      read = placeReader(line);
      continue;
    }
    const named = read(line);
    if (named) {
      const others = places.get(named.id);
      if (others) {
        others.push(named);
      } else {
        places.set(named.id, [named]);
      }
    }
  }
  if (places.size === 0) {
    throw new Error(`No named places in ${path}`);
  }
  return new NamedPlaces([...[...places.values()].flatMap(toPlace), ...others]);
}

/** A place of its lines: under its first official name, as the file has them in no order. */
function toPlace(lines: readonly NameLine[]): NamedPlace[] {
  const [first, ...others] = lines.toSorted((a, b) => Number(b.isOfficial) - Number(a.isOfficial));
  if (!first) {
    return [];
  }
  const { isOfficial: _, ...place } = first;
  return [others.length > 0 ? { ...place, otherNames: others.map(({ name }) => name) } : place];
}
