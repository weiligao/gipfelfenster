/**
 * A network of roads and paths, and the shortest ways on foot through it. Coordinates are Swiss ones (LV95) in meters,
 * with the elevation: ways meet where all three are the same, so a bridge doesn't meet the road below it.
 */

/** A way's points, as east, north and elevation after each other. */
export type Line = Float64Array;
export type Place = readonly [east: number, north: number];

export interface Walk {
  /** With the gaps between the places and the nearest path. */
  distanceM: number;
  ascentM: number;
  descentM: number;
  /** Walking time by the rule of thumb below, averaged over both directions: only to compare walks, never shown. */
  minutes: number;
}

/** Ways farther than this from every place are left out. */
const REACH_M = 4000;
/** How far a place may be from the nearest path. */
const MAX_GAP_M = 400;
/** A place joins every path almost as near as the nearest, so not only the wrong side of a road, but at most `MAX_JOINS`. */
const JOIN_WITHIN_M = 15;
const MAX_JOINS = 6;
/** Smaller pieces of network don't lead anywhere: places don't join them. */
const MIN_JUNCTIONS = 200;
/** Walks longer than this aren't looked for. */
const MAX_MINUTES = 240;

/** What one walks in an hour. */
export const PACE = { km: 4.2, upM: 300, downM: 500 };

/** The longer of the times for the distance and for the climb, and half of the other. */
function minutesOneWay(distance: number, up: number, down: number): number {
  const flat = distance / (PACE.km * 1000);
  const steep = up / PACE.upM + down / PACE.downM;
  return 60 * (Math.max(flat, steep) + Math.min(flat, steep) / 2);
}
/** The same both ways, so that the way back is the way there. */
const minutesOf = (distance: number, up: number, down: number) =>
  (minutesOneWay(distance, up, down) + minutesOneWay(distance, down, up)) / 2;
/** Across the gap between a place and a path. */
const gapMinutes = (distance: number) => distance / 50;

const CELL_M = 250;
const WEST = 2_400_000;
const SOUTH = 1_000_000;
const COLUMNS = 2000;
const ROWS = 1400;

/** The cells of a grid over Switzerland that are within `meters` of a place, or a little farther. */
function cellsNear(places: readonly Place[], meters: number): (east: number, north: number) => boolean {
  const cells = new Uint8Array(COLUMNS * ROWS);
  const cellOf = (east: number, north: number) => {
    const column = Math.floor((east - WEST) / CELL_M);
    const row = Math.floor((north - SOUTH) / CELL_M);
    return column >= 0 && column < COLUMNS && row >= 0 && row < ROWS ? row * COLUMNS + column : -1;
  };
  const reach = Math.ceil(meters / CELL_M);
  for (const [east, north] of places) {
    for (let dx = -reach; dx <= reach; dx++) {
      for (let dy = -reach; dy <= reach; dy++) {
        const cell = cellOf(east + dx * CELL_M, north + dy * CELL_M);
        if (cell >= 0 && Math.hypot(dx, dy) <= reach + 1) {
          cells[cell] = 1;
        }
      }
    }
  }
  return (east, north) => cells[cellOf(east, north)] === 1;
}

/** A point of a line near a place, where the place can join the network. */
interface Vertex {
  line: number;
  /** Which of the line's points. */
  index: number;
  east: number;
  north: number;
}
interface Join {
  node: number;
  gapM: number;
}

interface NearLine {
  line: Line;
  from: number;
  to: number;
}

export class NetworkBuilder {
  private readonly isInReach: (east: number, north: number) => boolean;
  private readonly isNearPlace: (east: number, north: number) => boolean;
  /** Nodes by their position on the map; `sameSpot` leads to the next one at another elevation. */
  private readonly nodeAt = new Map<number, number>();
  private readonly elevations: number[] = [];
  private readonly sameSpot: number[] = [];
  /** Edges: from, to, meters, meters up, meters down. */
  private readonly edges: number[] = [];
  /** Lines a place may join, kept whole. */
  private readonly nearLines: NearLine[] = [];
  /** For the size of each connected piece: the node a node hangs on. */
  private readonly parent: number[] = [];

  /** `starts` are where walks begin; walks lead to `stops`. */
  constructor(
    private readonly starts: readonly Place[],
    private readonly stops: readonly Place[],
    private readonly minJunctions = MIN_JUNCTIONS,
  ) {
    this.isInReach = cellsNear(starts, REACH_M);
    this.isNearPlace = cellsNear([...starts, ...stops], MAX_GAP_M);
  }

  add(line: Line): void {
    let near = false;
    let inReach = false;
    for (let i = 0; i < line.length; i += 3) {
      inReach ||= this.isInReach(line[i] ?? 0, line[i + 1] ?? 0);
      near ||= this.isNearPlace(line[i] ?? 0, line[i + 1] ?? 0);
    }
    if (!inReach || line.length < 6) {
      return;
    }
    const from = this.node(line, 0);
    const to = this.node(line, line.length - 3);
    this.unite(from, to);
    if (near) {
      this.nearLines.push({ line, from, to });
    } else {
      this.edge(from, to, line, 0, line.length / 3 - 1);
    }
  }

  build(): Network {
    const sizes = new Map<number, number>();
    for (let node = 0; node < this.parent.length; node++) {
      const root = this.root(node);
      sizes.set(root, (sizes.get(root) ?? 0) + 1);
    }
    const isLarge = ({ from }: NearLine) => (sizes.get(this.root(from)) ?? 0) >= this.minJunctions;
    /** The points of a line that become nodes, with their node. */
    const splits = new Map<number, Map<number, number>>();
    const nodeOf = ({ line: number, index }: Vertex): number => {
      const { line, from, to } = this.nearLines[number] as NearLine;
      if (index === 0) {
        return from;
      }
      if (index === line.length / 3 - 1) {
        return to;
      }
      const split = splits.get(number) ?? new Map<number, number>();
      splits.set(number, split);
      const node = split.get(index) ?? this.newNode(line[index * 3 + 2] ?? 0);
      split.set(index, node);
      return node;
    };
    const vertices = new VertexIndex();
    for (const [number, near] of this.nearLines.entries()) {
      if (isLarge(near)) {
        vertices.add(near.line, number);
      }
    }
    const joins = (place: Place): Join[] =>
      vertices.nearest(place).map(({ vertex, distance }) => ({ node: nodeOf(vertex), gapM: distance }));
    const startJoins = this.starts.map(joins);
    const stopJoins = this.stops.map(joins);

    for (const [number, { line, from, to }] of this.nearLines.entries()) {
      const last = line.length / 3 - 1;
      let [node, index] = [from, 0];
      for (const [next, nextNode] of [...(splits.get(number) ?? [])].sort(([a], [b]) => a - b)) {
        this.edge(node, nextNode, line, index, next);
        [node, index] = [nextNode, next];
      }
      this.edge(node, to, line, index, last);
    }
    return new Network(this.elevations.length, this.edges, startJoins, stopJoins);
  }

  private newNode(elevation: number): number {
    this.elevations.push(elevation);
    return this.elevations.length - 1;
  }

  private node(line: Line, at: number): number {
    // To 5 cm; the two numbers fit into the 53 bits of one.
    const spot = Math.round(((line[at] ?? 0) - WEST) * 20) * 2 ** 24 + Math.round(((line[at + 1] ?? 0) - SOUTH) * 20);
    const elevation = line[at + 2] ?? 0;
    const first = this.nodeAt.get(spot);
    for (let node = first ?? -1; node >= 0; node = this.sameSpot[node] ?? -1) {
      if (Math.abs((this.elevations[node] ?? 0) - elevation) < 0.05) {
        return node;
      }
    }
    const node = this.newNode(elevation);
    this.parent[node] = node;
    this.sameSpot[node] = first ?? -1;
    this.nodeAt.set(spot, node);
    return node;
  }

  private edge(from: number, to: number, line: Line, first: number, last: number): void {
    let [distance, up, down] = [0, 0, 0];
    for (let i = first * 3; i < last * 3; i += 3) {
      distance += Math.hypot((line[i + 3] ?? 0) - (line[i] ?? 0), (line[i + 4] ?? 0) - (line[i + 1] ?? 0));
      const climb = (line[i + 5] ?? 0) - (line[i + 2] ?? 0);
      up += Math.max(climb, 0);
      down += Math.max(-climb, 0);
    }
    this.edges.push(from, to, distance, up, down);
  }

  private root(node: number): number {
    let at = node;
    for (let up = this.parent[at] ?? at; up !== at; up = this.parent[at] ?? at) {
      this.parent[at] = this.parent[up] ?? up;
      at = up;
    }
    return at;
  }

  private unite(a: number, b: number): void {
    this.parent[this.root(a)] = this.root(b);
  }
}

/** Points of lines by where they are. */
class VertexIndex {
  private static readonly CELL_M = 100;
  private readonly cells = new Map<number, Vertex[]>();

  add(line: Line, number: number): void {
    for (let i = 0; i < line.length; i += 3) {
      const vertex = { line: number, index: i / 3, east: line[i] ?? 0, north: line[i + 1] ?? 0 };
      const key = this.key(vertex.east, vertex.north);
      const cell = this.cells.get(key);
      if (cell) {
        cell.push(vertex);
      } else {
        this.cells.set(key, [vertex]);
      }
    }
  }

  /** Those nearest to the place, by the constants above. */
  nearest([east, north]: Place): { vertex: Vertex; distance: number }[] {
    const reach = Math.ceil(MAX_GAP_M / VertexIndex.CELL_M);
    const found: { vertex: Vertex; distance: number }[] = [];
    let limit = MAX_GAP_M;
    for (let dx = -reach; dx <= reach; dx++) {
      for (let dy = -reach; dy <= reach; dy++) {
        const key = this.key(east + dx * VertexIndex.CELL_M, north + dy * VertexIndex.CELL_M);
        for (const vertex of this.cells.get(key) ?? []) {
          const distance = Math.hypot(vertex.east - east, vertex.north - north);
          if (distance <= limit) {
            found.push({ vertex, distance });
            limit = Math.min(limit, distance + JOIN_WITHIN_M);
          }
        }
      }
    }
    return found
      .filter(({ distance }) => distance <= limit)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, MAX_JOINS);
  }

  private key(east: number, north: number): number {
    return Math.floor(east / VertexIndex.CELL_M) * 1e6 + Math.floor(north / VertexIndex.CELL_M);
  }
}

/** The nodes still to visit, the one reached soonest first. */
class Queue {
  private readonly nodes: number[] = [];
  private readonly minutes: number[] = [];

  push(node: number, minutes: number): void {
    let i = this.nodes.length;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if ((this.minutes[parent] ?? 0) <= minutes) {
        break;
      }
      this.set(i, parent);
      i = parent;
    }
    this.nodes[i] = node;
    this.minutes[i] = minutes;
  }

  pop(): { node: number; minutes: number } | null {
    const [node, minutes] = [this.nodes[0], this.minutes[0]];
    const [lastNode, lastMinutes] = [this.nodes.pop(), this.minutes.pop()];
    if (node === undefined || minutes === undefined || lastNode === undefined || lastMinutes === undefined) {
      return null;
    }
    const length = this.nodes.length;
    if (length > 0) {
      let i = 0;
      for (let child = 1; child < length; child = 2 * i + 1) {
        if (child + 1 < length && (this.minutes[child + 1] ?? 0) < (this.minutes[child] ?? 0)) {
          child++;
        }
        if ((this.minutes[child] ?? 0) >= lastMinutes) {
          break;
        }
        this.set(i, child);
        i = child;
      }
      this.nodes[i] = lastNode;
      this.minutes[i] = lastMinutes;
    }
    return { node, minutes };
  }

  private set(to: number, from: number): void {
    this.nodes[to] = this.nodes[from] ?? 0;
    this.minutes[to] = this.minutes[from] ?? 0;
  }
}

export class Network {
  /** The edges of node `n` are those from `firstEdge[n]` to `firstEdge[n + 1]`, each edge once per direction. */
  private readonly firstEdge: Uint32Array;
  private readonly to: Uint32Array;
  /** Per edge: meters, up, down, minutes. */
  private readonly lengths: Float32Array;
  /** Per node, in the search under way: meters, up, down, minutes. */
  private readonly reached: Float64Array;
  /** The number of the search that last reached a node, and that last left it. */
  private readonly reachedIn: Uint32Array;
  private readonly leftIn: Uint32Array;
  private search = 0;

  constructor(
    readonly nodeCount: number,
    edges: readonly number[],
    private readonly startJoins: readonly Join[][],
    private readonly stopJoins: readonly Join[][],
  ) {
    this.firstEdge = new Uint32Array(nodeCount + 1);
    this.to = new Uint32Array((edges.length / 5) * 2);
    this.lengths = new Float32Array(this.to.length * 4);
    for (let i = 0; i < edges.length; i += 5) {
      for (const node of [edges[i] ?? 0, edges[i + 1] ?? 0]) {
        this.firstEdge[node + 1] = (this.firstEdge[node + 1] ?? 0) + 1;
      }
    }
    for (let node = 0; node < nodeCount; node++) {
      this.firstEdge[node + 1] = (this.firstEdge[node + 1] ?? 0) + (this.firstEdge[node] ?? 0);
    }
    const next = this.firstEdge.slice();
    const put = (from: number, to: number, distance: number, up: number, down: number) => {
      const at = next[from] ?? 0;
      next[from] = at + 1;
      this.to[at] = to;
      this.lengths.set([distance, up, down, minutesOf(distance, up, down)], at * 4);
    };
    for (let i = 0; i < edges.length; i += 5) {
      const [from = 0, to = 0, distance = 0, up = 0, down = 0] = edges.slice(i, i + 5);
      put(from, to, distance, up, down);
      put(to, from, distance, down, up);
    }
    this.reached = new Float64Array(nodeCount * 4);
    this.reachedIn = new Uint32Array(nodeCount);
    this.leftIn = new Uint32Array(nodeCount);
  }

  /** The walks from a start to each of `stops` (numbers in the builder's lists) that can be reached. */
  walks(start: number, stops: readonly number[]): Map<number, Walk> {
    this.search++;
    const queue = new Queue();
    const reach = (node: number, distance: number, up: number, down: number, minutes: number) => {
      if (this.reachedIn[node] !== this.search || minutes < (this.reached[node * 4 + 3] ?? 0)) {
        this.reachedIn[node] = this.search;
        const at = node * 4;
        this.reached[at] = distance;
        this.reached[at + 1] = up;
        this.reached[at + 2] = down;
        this.reached[at + 3] = minutes;
        queue.push(node, minutes);
      }
    };
    const stopsAt = new Map<number, { stop: number; gapM: number }[]>();
    for (const stop of stops) {
      for (const { node, gapM } of this.stopJoins[stop] ?? []) {
        stopsAt.set(node, [...(stopsAt.get(node) ?? []), { stop, gapM }]);
      }
    }
    const joined = stops.filter((stop) => (this.stopJoins[stop] ?? []).length > 0).length;
    for (const { node, gapM } of this.startJoins[start] ?? []) {
      reach(node, gapM, 0, 0, gapMinutes(gapM));
    }
    const walks = new Map<number, Walk>();
    for (let next = queue.pop(); next; next = queue.pop()) {
      const { node, minutes } = next;
      // Nothing reached from here on makes a walk shorter.
      if (
        minutes > MAX_MINUTES ||
        (walks.size === joined && [...walks.values()].every((walk) => walk.minutes <= minutes))
      ) {
        break;
      }
      if (this.leftIn[node] === this.search) {
        continue;
      }
      this.leftIn[node] = this.search;
      const [distance = 0, up = 0, down = 0] = this.reached.subarray(node * 4, node * 4 + 3);
      for (const { stop, gapM } of stopsAt.get(node) ?? []) {
        const total = minutes + gapMinutes(gapM);
        if (total < (walks.get(stop)?.minutes ?? Infinity)) {
          walks.set(stop, { distanceM: distance + gapM, ascentM: up, descentM: down, minutes: total });
        }
      }
      for (let edge = this.firstEdge[node] ?? 0; edge < (this.firstEdge[node + 1] ?? 0); edge++) {
        const to = this.to[edge] ?? 0;
        if (this.leftIn[to] !== this.search) {
          const at = edge * 4;
          reach(
            to,
            distance + (this.lengths[at] ?? 0),
            up + (this.lengths[at + 1] ?? 0),
            down + (this.lengths[at + 2] ?? 0),
            minutes + (this.lengths[at + 3] ?? 0),
          );
        }
      }
    }
    return walks;
  }
}
