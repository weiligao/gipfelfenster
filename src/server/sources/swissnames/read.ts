import "server-only";
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { placeReader } from "@/lib/sources/swissnames/place";
import { NamedPlaces, type NamedPlace } from "@/lib/tours/named-places";

/** Reads the summits, passes, huts and stops from swissNAMES3D's table of points (80 MB). Throws without any. */
export async function readNamedPlaces(path: string): Promise<NamedPlaces> {
  let read: ReturnType<typeof placeReader> | null = null;
  /** A place with names in several languages has a line for each: the first one counts. */
  const places = new Map<string, NamedPlace>();
  for await (const line of createInterface({ input: createReadStream(path), crlfDelay: Infinity })) {
    if (read === null) {
      read = placeReader(line);
      continue;
    }
    const place = read(line);
    if (place && !places.has(place.id)) {
      places.set(place.id, place);
    }
  }
  if (places.size === 0) {
    throw new Error(`No named places in ${path}`);
  }
  return new NamedPlaces([...places.values()]);
}
