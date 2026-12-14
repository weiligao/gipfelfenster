/**
 * Reads swisstopo's official directory of localities with postcodes (Amtliches
 * Ortschaftenverzeichnis, the WGS84 CSV): one row per locality and municipality, with a
 * point in the locality. Used to name the locality an access point lies in or near, for the
 * link to MeteoSwiss's local forecast.
 */
import { distanceKm, type LonLat } from "../../geo";

export interface Locality {
  name: string;
  /** Four digits, e.g. "6490". */
  postcode: string;
  position: LonLat;
}

/**
 * Localities named after a postal district ("Lausanne 25", "Laax GR 2") are left out: they
 * have no local forecast page of their own.
 */
const NUMBERED = /\d$/;

export function parseLocalities(text: string): Locality[] {
  const [header, ...lines] = text.replace(/^﻿/, "").split(/\r?\n/);
  const columns = (header ?? "").split(";");
  const column = (name: string): number => {
    const index = columns.indexOf(name);
    if (index < 0) {
      throw new Error(`The locality directory has no ${name} column`);
    }
    return index;
  };
  const name = column("Ortschaftsname");
  const postcode = column("PLZ4");
  const lon = column("E");
  const lat = column("N");

  // A locality spread over several municipalities has a row for each; one is enough.
  const localities = new Map<string, Locality>();
  for (const line of lines) {
    const fields = line.split(";");
    const locality = {
      name: fields[name]?.trim() ?? "",
      postcode: fields[postcode]?.trim() ?? "",
      position: { lon: Number(fields[lon]), lat: Number(fields[lat]) },
    };
    if (
      !locality.name ||
      NUMBERED.test(locality.name) ||
      !/^\d{4}$/.test(locality.postcode) ||
      !Number.isFinite(locality.position.lon) ||
      !Number.isFinite(locality.position.lat)
    ) {
      continue;
    }
    const key = `${locality.name}|${locality.postcode}`;
    if (!localities.has(key)) {
      localities.set(key, locality);
    }
  }
  return [...localities.values()];
}

/** The locality whose point is nearest to `position`, or null without any. */
export function nearestLocality(position: LonLat, localities: readonly Locality[]): Locality | null {
  let best: { locality: Locality; km: number } | null = null;
  for (const locality of localities) {
    const km = distanceKm(position, locality.position);
    if (best === null || km < best.km) {
      best = { locality, km };
    }
  }
  return best?.locality ?? null;
}
