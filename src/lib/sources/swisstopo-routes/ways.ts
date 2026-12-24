import type { Vertex } from "../geopackage";

/**
 * The ways through a line that is drawn in several parts: an approach and a loop, two starts for one
 * summit, a summit beside the way. The parts are joined where they touch, and every way through them to
 * the target and on is listed; which one the tour takes is for `placeTarget` to find.
 */

/** Parts this close touch: a little more than the distance between two vertices. */
const TOUCH_M = 30;

interface Edge {
  from: number;
  to: number;
  vertices: readonly Vertex[];
}

const distance = (a: Vertex, b: Vertex) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/**
 * The ways from a free end to `target`, a vertex of the line, and those that go on from there to a free
 * end, also back to the same one another way. Each is listed in one direction. A line in one part is its
 * own only way; one with a gap, for example where a lift is taken, has none.
 */
export function waysThrough(parts: readonly (readonly Vertex[])[], target: Vertex): Vertex[][] {
  const [only, ...others] = parts;
  if (only && others.length === 0) {
    return [[...only]];
  }
  const { nodes, edges } = network(parts, target);
  if (!connected(nodes.length, edges)) {
    return [];
  }
  const goal = nodes.findIndex((node) => distance(node, target) <= TOUCH_M);
  const rest = nodes.map((_, node) => node).filter((node) => node !== goal);
  const free = rest.filter((node) => edges.filter(({ from, to }) => from === node || to === node).length === 1);
  // A loop without a free end can start anywhere.
  const ends = new Set(free.length > 0 ? free : rest);

  /** From the target to an end, without taking a part twice. */
  const down: Vertex[][] = [];
  const walk = (node: number, way: readonly Vertex[], used: ReadonlySet<Edge>) => {
    if (ends.has(node)) {
      down.push([...way]);
    }
    for (const edge of edges) {
      if (used.has(edge) || (edge.from !== node && edge.to !== node)) {
        continue;
      }
      const forward = edge.from === node;
      const vertices = forward ? edge.vertices : edge.vertices.toReversed();
      walk(forward ? edge.to : edge.from, [...way, ...vertices], new Set([...used, edge]));
    }
  };
  walk(goal, [], new Set());
  return down.flatMap((way, i) => [way, ...down.slice(i + 1).map((other) => [...way.toReversed(), ...other])]);
}

/** The parts as a network: cut at the target and where another part's end touches them, with ends that touch as one node. */
function network(parts: readonly (readonly Vertex[])[], target: Vertex): { nodes: Vertex[]; edges: Edge[] } {
  const endsOf = (part: readonly Vertex[]) => [part[0], part.at(-1)].filter((end) => end !== undefined);
  const pieces = parts.flatMap((part, i) => {
    const touching = [target, ...parts.flatMap((other, j) => (i === j ? [] : endsOf(other)))];
    const cuts = touching.flatMap((end) => {
      const distances = part.map((vertex) => distance(vertex, end));
      const nearest = Math.min(...distances);
      const at = distances.indexOf(nearest);
      const atEnd = endsOf(part).some((own) => distance(own, end) <= TOUCH_M);
      return nearest <= TOUCH_M && !atEnd ? [at] : [];
    });
    const bounds = [...new Set([0, ...cuts, part.length - 1])].sort((a, b) => a - b);
    return bounds.slice(1).map((to, k) => part.slice(bounds[k], to + 1));
  });
  const nodes: Vertex[] = [];
  const nodeOf = (place: Vertex) => {
    const known = nodes.findIndex((node) => distance(node, place) <= TOUCH_M);
    return known >= 0 ? known : nodes.push(place) - 1;
  };
  const edges = pieces.flatMap((vertices): Edge[] => {
    const [first, last] = [vertices[0], vertices.at(-1)];
    return first && last && vertices.length > 1 ? [{ from: nodeOf(first), to: nodeOf(last), vertices }] : [];
  });
  // A stub between two parts that touch anyway.
  return { nodes, edges: edges.filter(({ from, to, vertices }) => from !== to || vertices.length > 3) };
}

function connected(nodeCount: number, edges: readonly Edge[]): boolean {
  const reached = new Set([0]);
  for (const node of reached) {
    // A set's iteration also visits what is added on the way.
    for (const { from, to } of edges) {
      if (from === node || to === node) {
        reached.add(from).add(to);
      }
    }
  }
  return reached.size === nodeCount;
}
