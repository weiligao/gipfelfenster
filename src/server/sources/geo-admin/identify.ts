import "server-only";
import { z } from "zod";
import { getWithRetry, type GetOptions } from "@/server/sources/http";

/**
 * Every feature of a layer on geo.admin.ch with its outline, for the data that has no file to download. Only in
 * GitHub Actions, never from the app.
 */

const IDENTIFY = "https://api3.geo.admin.ch/rest/services/api/MapServer/identify";
/** The most the API returns at once. */
const PAGE = 200;
/** Switzerland and a little beyond, in degrees. */
const EXTENT = "5.5,45.5,11,48";

const FIND = "https://api3.geo.admin.ch/rest/services/api/MapServer/find";

const pageSchema = z.object({ results: z.array(z.unknown()) });

export async function allFeatures(layer: string, options: GetOptions): Promise<unknown[]> {
  const features: unknown[] = [];
  // A layer of areas and lines gets a page of each at once: the offset counts pages, not what came back.
  for (let offset = 0; ; offset += PAGE) {
    const query = new URLSearchParams({
      geometry: EXTENT,
      geometryType: "esriGeometryEnvelope",
      geometryFormat: "geojson",
      imageDisplay: "0,0,0",
      mapExtent: "0,0,0,0",
      tolerance: "0",
      sr: "4326",
      lang: "de",
      layers: `all:${layer}`,
      limit: String(PAGE),
      offset: String(offset),
    });
    const response = await getWithRetry(`${IDENTIFY}?${query}`, options);
    if (response === null) {
      throw new Error(`geo.admin.ch has no layer ${layer}`);
    }
    const { results } = pageSchema.parse(await response.json());
    features.push(...results);
    if (results.length < PAGE) {
      return features;
    }
  }
}

/** The features of a layer whose attribute `field` is `value`, with their geometry, in one request: this service has no pages (804 roads of one type came at once). */
export async function findFeatures(
  layer: string,
  { field, value }: { field: string; value: string },
  options: GetOptions,
): Promise<unknown[]> {
  const query = new URLSearchParams({
    layer,
    searchField: field,
    searchText: value,
    contains: "false",
    returnGeometry: "true",
    geometryFormat: "geojson",
    sr: "4326",
  });
  const response = await getWithRetry(`${FIND}?${query}`, options);
  if (response === null) {
    throw new Error(`geo.admin.ch has no layer ${layer}`);
  }
  return pageSchema.parse(await response.json()).results;
}
