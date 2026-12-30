// Obstacle avoidance: search over a grid made of element borders around the ends of a line.
import type { Box, Point, Route, RouteRequest } from "@rol/plugin-api";
import { ends, orthogonalLine, rectangular, waypoints, type Ends } from "./lines.ts";

const MARGIN = 12;
const REACH = 100;
const TURN = 30;

/** Whether a right-angle segment goes through the inside of an element. */
const cuts = (a: Point, b: Point, box: Box): boolean =>
  Math.min(a.x, b.x) < box.x + box.width &&
  Math.max(a.x, b.x) > box.x &&
  Math.min(a.y, b.y) < box.y + box.height &&
  Math.max(a.y, b.y) > box.y;

/** Side of a cell of the element index. */
const CELL = 256;
/** An element or segment spanning more cells is not spread over cells: it is checked by enumeration. */
const MAX_CELLS = 4096;
/** With more obstacles around a segment no detour is searched: the grid grows with the square of their number. */
const MAX_NEAR = 48;
/** Limit of search steps for all lines of a request: routes of the reference Layer fit into 1 s. */
const TOTAL_STEPS = 300_000;

interface Item {
  box: Box;
  /** The element itself and its containers. */
  chain: string[];
}

/** Elements of a request by cells of the plane: obstacles are searched around a line, not by going through all. */
function index(request: RouteRequest) {
  const parents = new Map(request.boxes.map((item) => [item.key, item.parent]));
  const chain = (key: string): string[] => {
    const out = [key];
    for (let at = parents.get(key); at != null && !out.includes(at); at = parents.get(at)) out.push(at);
    return out;
  };
  const items: Item[] = request.boxes.map(({ key, box }) => ({ box, chain: chain(key) }));
  /** Cells of a rectangle; null means there are too many or the numbers are beyond exact integers. */
  const covered = (left: number, top: number, right: number, bottom: number): string[] | null => {
    const [i0, i1] = [Math.floor(left / CELL), Math.floor(right / CELL)];
    const [j0, j1] = [Math.floor(top / CELL), Math.floor(bottom / CELL)];
    if (![i0, i1, j0, j1].every(Number.isSafeInteger) || (i1 - i0 + 1) * (j1 - j0 + 1) > MAX_CELLS) return null;
    const out: string[] = [];
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) out.push(`${i} ${j}`);
    return out;
  };
  const cells = new Map<string, Item[]>();
  const wide: Item[] = [];
  for (const item of items) {
    const { x, y, width, height } = item.box;
    const own = covered(x, y, x + width, y + height);
    if (own === null) wide.push(item);
    for (const at of own ?? []) {
      const cell = cells.get(at);
      if (cell === undefined) cells.set(at, [item]);
      else cell.push(item);
    }
  }
  /** Calls visit once for each element near the rectangle; true from visit stops the traversal. */
  const near = (left: number, top: number, right: number, bottom: number, visit: (item: Item) => boolean): void => {
    const seen = new Set<Item>();
    const around = covered(left, top, right, bottom);
    const groups = around === null ? [items] : [...around.map((at) => cells.get(at) ?? []), wide];
    for (const group of groups) {
      for (const item of group) {
        if (seen.has(item)) continue;
        seen.add(item);
        if (visit(item)) return;
      }
    }
  };
  return { chain, near };
}

type Index = ReturnType<typeof index>;

/** A foreign element: not an end, not its container and not the content of an end. */
function obstacle(at: Index, from: string, to: string): (item: Item) => boolean {
  const containers = new Set([...at.chain(from), ...at.chain(to)]);
  return ({ chain }) => !containers.has(chain[0]!) && !chain.includes(from) && !chain.includes(to);
}

/** Obstacles the polyline goes through; limit stops the search. */
function crossed(at: Index, points: Point[], foreign: (item: Item) => boolean, limit: number): Box[] {
  const out = new Set<Box>();
  for (let i = 1; i < points.length && out.size < limit; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    at.near(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y), (item) => {
      if (cuts(a, b, item.box) && foreign(item)) out.add(item.box);
      return out.size >= limit;
    });
  }
  return [...out];
}

interface Step {
  x: number;
  y: number;
  /** 0 means arrived horizontally, 1 vertically. */
  axis: number;
  cost: number;
  rank: number;
  back: Step | null;
}

/** Queue in ascending order of rank: a binary heap. */
function push(heap: Step[], step: Step): void {
  let at = heap.push(step) - 1;
  while (at > 0) {
    const up = (at - 1) >> 1;
    if (heap[up]!.rank <= step.rank) break;
    heap[at] = heap[up]!;
    at = up;
  }
  heap[at] = step;
}

function pop(heap: Step[]): Step {
  const top = heap[0]!;
  const last = heap.pop()!;
  if (heap.length > 0) {
    let at = 0;
    for (;;) {
      let low = 2 * at + 1;
      if (low >= heap.length) break;
      if (low + 1 < heap.length && heap[low + 1]!.rank < heap[low]!.rank) low++;
      if (heap[low]!.rank >= last.rank) break;
      heap[at] = heap[low]!;
      at = low;
    }
    heap[at] = last;
  }
  return top;
}

interface Budget {
  steps: number;
}

/** Path from start to goal around near; null means there is no path or the steps ran out. */
function search(start: Point, goal: Point, near: Box[], budget: Budget): Point[] | null {
  const axis = (values: number[]): number[] => [...new Set(values)].sort((a, b) => a - b);
  const xs = axis([start.x, goal.x, ...near.flatMap((b) => [b.x - MARGIN, b.x + b.width + MARGIN])]);
  const ys = axis([start.y, goal.y, ...near.flatMap((b) => [b.y - MARGIN, b.y + b.height + MARGIN])]);
  const [gx, gy] = [xs.indexOf(goal.x), ys.indexOf(goal.y)];
  const best = new Map<number, number>();
  const heap: Step[] = [];
  push(heap, { x: xs.indexOf(start.x), y: ys.indexOf(start.y), axis: -1, cost: 0, rank: 0, back: null });
  while (heap.length > 0) {
    if (budget.steps-- <= 0) return null;
    const step = pop(heap);
    if (step.x === gx && step.y === gy) {
      const path: Point[] = [];
      for (let at: Step | null = step; at !== null; at = at.back) path.push({ x: xs[at.x]!, y: ys[at.y]! });
      return path.reverse();
    }
    const here = { x: xs[step.x]!, y: ys[step.y]! };
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [x, y] = [step.x + dx, step.y + dy];
      if (x < 0 || y < 0 || x >= xs.length || y >= ys.length) continue;
      const there = { x: xs[x]!, y: ys[y]! };
      if (near.some((box) => cuts(here, there, box))) continue;
      const turned = dx === 0 ? 1 : 0;
      const cost =
        step.cost + Math.abs(there.x - here.x) + Math.abs(there.y - here.y) +
        (step.axis >= 0 && step.axis !== turned ? TURN : 0);
      const id = (y * xs.length + x) * 2 + turned;
      if (cost >= (best.get(id) ?? Infinity)) continue;
      best.set(id, cost);
      const rank = cost + Math.abs(goal.x - there.x) + Math.abs(goal.y - there.y);
      push(heap, { x, y, axis: turned, cost, rank, back: step });
    }
  }
  return null;
}

/** A segment between points: obstacles are taken around it and added while the path hits new ones. */
function leg(start: Point, goal: Point, at: Index, foreign: (item: Item) => boolean, budget: Budget): Point[] | null {
  const left = Math.min(start.x, goal.x) - REACH;
  const top = Math.min(start.y, goal.y) - REACH;
  const right = Math.max(start.x, goal.x) + REACH;
  const bottom = Math.max(start.y, goal.y) + REACH;
  const near = new Set<Box>();
  at.near(left, top, right, bottom, (item) => {
    const { x, y, width, height } = item.box;
    if (x < right && x + width > left && y < bottom && y + height > top && foreign(item)) near.add(item.box);
    return near.size > MAX_NEAR;
  });
  for (;;) {
    if (near.size > MAX_NEAR) return null;
    const path = search(start, goal, [...near], budget);
    if (path === null) return null;
    const more = crossed(at, path, foreign, MAX_NEAR + 1);
    if (more.length === 0) return path;
    for (const box of more) near.add(box);
  }
}

function around(at: Index, ofLine: Ends, maxSteps: number, total: Budget): Point[] {
  const plain = orthogonalLine(ofLine);
  const { line, from, to, start } = ofLine;
  if ((line.from === line.to && line.bends.length === 0) || total.steps <= 0) return plain;
  const foreign = obstacle(at, line.from, line.to);
  if (crossed(at, plain, foreign, 1).length === 0) return plain;
  const way = waypoints(ofLine);
  const allowed = Math.min(maxSteps, total.steps);
  const budget = { steps: allowed };
  const points: Point[] = [start];
  let found = true;
  for (let i = 1; i < way.length && found; i++) {
    const path = leg(way[i - 1]!, way[i]!, at, foreign, budget);
    if (path === null) found = false;
    else points.push(...path.slice(1));
  }
  total.steps -= allowed - Math.max(0, budget.steps);
  // The found path is already at right angles: what remains is to remove extra points and clip at the ends.
  return found ? rectangular(points, from, to, line.bends) : plain;
}

/** The avoid mode with a limit on search steps per line and for all lines of a request. */
export const avoidRoute = (maxSteps: number, totalSteps = TOTAL_STEPS): Route => ({
  route: (request) => {
    const at = index(request);
    const total = { steps: totalSteps };
    return ends(request).map((ofLine) => around(at, ofLine, maxSteps, total));
  },
});
