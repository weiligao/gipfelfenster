import { useEffect, useRef, useState } from "react";
import type { Sourced } from "@/lib/sourced";
import type { TourGeometry } from "@/lib/tours/summary";

/** Where the tours go, by ID: null when it couldn't be loaded, missing while it loads. */
export type Geometries = ReadonlyMap<number, Sourced<TourGeometry> | null>;

/** Fetches where each tour goes. What is loaded stays, so switching between a tour's variants needs no request. */
export function useGeometries(ids: readonly number[]): Geometries {
  const [geometries, setGeometries] = useState<Geometries>(new Map());
  const requested = useRef(new Set<number>());
  const key = ids.toSorted((a, b) => a - b).join();
  useEffect(() => {
    const load = async (id: number) => {
      let geometry: Sourced<TourGeometry> | null = null;
      try {
        const response = await fetch(`/api/tours/${id}/geometry`);
        geometry = response.ok ? ((await response.json()) as Sourced<TourGeometry>) : null;
      } catch {
        // Offline: asked again when a tour is chosen the next time.
      }
      if (!geometry) {
        requested.current.delete(id);
      }
      setGeometries((before) => new Map(before).set(id, geometry));
    };
    for (const id of key.split(",").filter(Boolean).map(Number)) {
      if (!requested.current.has(id)) {
        requested.current.add(id);
        void load(id);
      }
    }
  }, [key]);
  return geometries;
}
