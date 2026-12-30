import { z } from "zod";
import type { LonLat } from "../../geo";
import { elementsOf } from "./huts";

/** The via ferratas in OpenStreetMap with a grade (`via_ferrata_scale`), as an Overpass server answers `VIA_FERRATAS_QUERY`. */

export const VIA_FERRATAS_QUERY = [
  "[out:json][timeout:60];",
  'area["ISO3166-1"="CH"][admin_level=2]->.ch;',
  "nwr(area.ch)[via_ferrata_scale];",
  "out geom;",
].join("");

const vertexSchema = z.object({ lat: z.number(), lon: z.number() });
const elementSchema = z.object({
  type: z.enum(["node", "way", "relation"]),
  id: z.number(),
  lat: z.number().optional(),
  lon: z.number().optional(),
  geometry: z.array(vertexSchema).optional(),
  members: z.array(z.object({ geometry: z.array(vertexSchema.nullable()).optional() })).optional(),
  tags: z.record(z.string(), z.string()),
});

export interface GradedFerrata {
  type: "node" | "way" | "relation";
  url: string;
  name: string | null;
  /** The tag as it is: "3-", "4+", "K4", "3.5". */
  scale: string;
  /** Its number: 1 … 6. */
  level: number;
  vertices: LonLat[];
}

/**
 * The tag's number on the scale K1 … K6, whose plus and minus the app doesn't have; between two numbers the harder one.
 * Null for 0 (a secured path) and for anything else.
 */
export function ferrataLevel(scale: string): number | null {
  const match = /^k?([1-6])(?:[+-]|(\.5)|[/-]([1-6]))?$/i.exec(scale.trim());
  if (!match) {
    return null;
  }
  const level = Number(match[1]);
  return Math.min(6, Math.max(level + (match[2] ? 1 : 0), Number(match[3] ?? 0)));
}

/** A bridge's grade is left out: it says nothing of a way up, and some are only guessed. */
export function parseViaFerratas(answer: unknown): GradedFerrata[] {
  return elementsOf(answer, elementSchema).flatMap(({ type, id, lat, lon, geometry, members, tags }) => {
    const scale = tags.via_ferrata_scale ?? "";
    const level = ferrataLevel(scale);
    const vertices =
      lat !== undefined && lon !== undefined
        ? [{ lat, lon }]
        : (geometry ??
          (members ?? []).flatMap((member) => (member.geometry ?? []).filter((vertex) => vertex !== null)));
    if (level === null || vertices.length === 0 || (tags.bridge !== undefined && tags.bridge !== "no")) {
      return [];
    }
    const url = `https://www.openstreetmap.org/${type}/${id}`;
    return [{ type, url, name: tags.name ?? null, scale, level, vertices }];
  });
}
