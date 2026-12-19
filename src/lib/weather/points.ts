/**
 * The places to ask the forecast for: every access point, summit and pass of the tours,
 * snapped to about 1 km and 50 m of elevation, so places close together are asked once.
 * The models' grid is 1–2 km, so snapping changes nothing they can tell apart.
 */

/** Where to read the forecast: a place and its elevation in meters, or null when unknown. */
export interface ForecastPoint {
  lat: number;
  lon: number;
  elevationM: number | null;
}

export interface WeatherNode {
  id: number;
  lon: number;
  lat: number;
  elevationM: number | null;
}

export interface WeatherPlace {
  point: ForecastPoint;
  nodeIds: number[];
}

export function weatherPlaces(nodes: readonly WeatherNode[]): WeatherPlace[] {
  const places = new Map<string, WeatherPlace>();
  for (const node of nodes) {
    const point: ForecastPoint = {
      lat: Math.round(node.lat * 100) / 100,
      lon: Math.round(node.lon * 100) / 100,
      elevationM: node.elevationM === null ? null : Math.round(node.elevationM / 50) * 50,
    };
    const key = `${point.lat}|${point.lon}|${point.elevationM}`;
    const place = places.get(key);
    if (place) {
      place.nodeIds.push(node.id);
    } else {
      places.set(key, { point, nodeIds: [node.id] });
    }
  }
  return [...places.values()];
}
