import type { LonLat } from "./geo";

/**
 * Places found by where they are. A cell is as wide as `reachKm`: whatever is that near a place lies in its cell or
 * one next to it.
 */
export class Grid<T> {
  private readonly cells = new Map<number, { place: LonLat; value: T }[]>();
  private readonly cellLat: number;
  private readonly cellLon: number;

  constructor(readonly reachKm: number) {
    this.cellLat = reachKm / 111;
    // At 45.5° N, south of Switzerland, where a degree of longitude is longest.
    this.cellLon = reachKm / (111 * Math.cos((45.5 * Math.PI) / 180));
  }

  add(place: LonLat, value: T): void {
    const key = this.key(place);
    const cell = this.cells.get(key);
    if (cell) {
      cell.push({ place, value });
    } else {
      this.cells.set(key, [{ place, value }]);
    }
  }

  /** Everything within reach of `place`, and some that is a little farther: the caller measures. */
  around(place: LonLat): { place: LonLat; value: T }[] {
    return [-1, 0, 1].flatMap((dx) => [-1, 0, 1].flatMap((dy) => this.cells.get(this.key(place, dx, dy)) ?? []));
  }

  private key(place: LonLat, dx = 0, dy = 0): number {
    return (Math.floor(place.lon / this.cellLon) + dx) * 1e6 + Math.floor(place.lat / this.cellLat) + dy;
  }
}
