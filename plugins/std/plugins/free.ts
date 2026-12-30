// Free layout: given places do not move, the rest are put in layers or in a grid.
import type { Box, Layout, LayoutChild, LayoutRequest, LayoutResult, Point, Problem, Size, Value } from "@rol/plugin-api";
import { entry, number, onlyKeys, round, roundUp, text } from "./params.ts";

const WIDTH = 160;
const HEIGHT = 64;
const GAP = 40;
const PADDING = 16;

const side = (size: Value | null, name: "width" | "height"): number | null => {
  const written = number(entry(size, name));
  return written !== null && written > 0 ? written : null;
};

const fixedPlace = (place: Value | null): Point | null => {
  const x = number(entry(place, "x"));
  const y = number(entry(place, "y"));
  return x === null || y === null ? null : { x: round(x), y: round(y) };
};

const sizeOf = (child: LayoutChild): Size => ({
  width: roundUp(Math.max(side(child.size, "width") ?? child.defaultSize?.width ?? WIDTH, child.content.width)),
  height: roundUp(Math.max(side(child.size, "height") ?? child.defaultSize?.height ?? HEIGHT, child.content.height)),
});

const overlap = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** The side is indistinguishable at this coordinate: the box would take no room and would merge with another. */
const absorbed = (from: number, length: number): boolean => length > 0 && from + length === from;

const fits = (box: Box, taken: Box[]): boolean =>
  !absorbed(box.x, box.width) && !absorbed(box.y, box.height) && !taken.some((other) => overlap(box, other));

/** Shifts along the axis past the occupied ones until the place fits; null means there is nowhere further along this axis. */
function along(box: Box, taken: Box[], axis: "x" | "y"): Box | null {
  const length = axis === "x" ? "width" : "height";
  let moved = box;
  while (!fits(moved, taken)) {
    const busy = taken.filter((other) => overlap(moved, other));
    const edge = Math.max(...busy.map((other) => other[axis] + other[length])) + GAP;
    // An edge beyond finite numbers is not a place; without occupied ones it equals -Infinity.
    if (!Number.isFinite(edge) || round(edge) <= moved[axis]) return null;
    moved = { ...moved, [axis]: round(edge) };
  }
  return moved;
}

/** Places at the edges of occupied ones from any side: when there is no free room below or to the right. */
function around(box: Box, taken: Box[]): Box | null {
  const spots = (axis: "x" | "y", length: "width" | "height"): number[] => [
    0,
    ...taken
      .flatMap((other) => [other[axis] + other[length] + GAP, other[axis] - box[length] - GAP])
      .filter(Number.isFinite)
      .map(round),
  ];
  const rows = spots("y", "height");
  for (const x of spots("x", "width")) {
    for (const y of rows) {
      const moved = { ...box, x, y };
      if (fits(moved, taken)) return moved;
    }
  }
  return null;
}

/** The nearest down, then right, then from any side; the box stays where it is only if there is no free room. */
const settle = (box: Box, taken: Box[]): Box =>
  along(box, taken, "y") ?? along(box, taken, "x") ?? around(box, taken) ?? box;

/** Layer number of each child; a cycle is broken at the link that comes last in the standard order. */
function layers(count: number, links: [number, number][]): number[] {
  const next: number[][] = Array.from({ length: count }, () => []);
  const reaches = (from: number, to: number): boolean => {
    const seen = new Set<number>([from]);
    const queue = [from];
    for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
      if (at === to) return true;
      for (const following of next[at]!) {
        if (!seen.has(following)) {
          seen.add(following);
          queue.push(following);
        }
      }
    }
    return false;
  };
  const entering = new Array<number>(count).fill(0);
  for (const [from, to] of links) {
    if (from !== to && !reaches(to, from)) {
      next[from]!.push(to);
      entering[to]!++;
    }
  }
  const layer = new Array<number>(count).fill(0);
  const ready = entering.flatMap((n, i) => (n === 0 ? [i] : []));
  for (let at = 0; at < ready.length; at++) {
    const from = ready[at]!;
    for (const to of next[from]!) {
      layer[to] = Math.max(layer[to]!, layer[from]! + 1);
      if (--entering[to]! === 0) ready.push(to);
    }
  }
  return layer;
}

/** Places of the children being arranged: a column per layer from left to right. */
function layered(sizes: Size[], layer: number[]): Point[] {
  const widths: number[] = [];
  sizes.forEach((size, i) => (widths[layer[i]!] = Math.max(widths[layer[i]!] ?? 0, size.width)));
  const lefts: number[] = [];
  widths.reduce((left, width, i) => {
    lefts[i] = left;
    return left + width + GAP;
  }, 0);
  const bottoms: number[] = [];
  return sizes.map((size, i) => {
    const y = bottoms[layer[i]!] ?? 0;
    bottoms[layer[i]!] = y + size.height + GAP;
    return { x: lefts[layer[i]!]!, y };
  });
}

function grid(sizes: Size[]): Point[] {
  const columns = Math.ceil(Math.sqrt(sizes.length));
  const width = Math.max(0, ...sizes.map((size) => size.width)) + GAP;
  const tops: number[] = [0];
  sizes.forEach((size, i) => {
    const row = Math.floor(i / columns);
    tops[row + 1] = Math.max(tops[row + 1] ?? 0, tops[row]! + size.height + GAP);
  });
  return sizes.map((_, i) => ({ x: (i % columns) * width, y: tops[Math.floor(i / columns)]! }));
}

/** Linked ones go in layers, Objects without links in a grid below them. */
function automatic(sizes: Size[], linked: boolean[], links: [number, number][]): Point[] {
  const layer = layers(sizes.length, links);
  const joined = sizes.flatMap((_, i) => (linked[i] ? [i] : []));
  const alone = sizes.flatMap((_, i) => (linked[i] ? [] : [i]));
  const columns = layered(joined.map((i) => sizes[i]!), joined.map((i) => layer[i]!));
  const under = Math.max(0, ...columns.map((place, at) => place.y + sizes[joined[at]!]!.height + GAP));
  const out: Point[] = [];
  joined.forEach((i, at) => (out[i] = columns[at]!));
  grid(alone.map((i) => sizes[i]!)).forEach((place, at) => (out[alone[at]!] = { x: place.x, y: place.y + under }));
  return out;
}

function arrange(request: LayoutRequest): LayoutResult {
  const { children, header } = request;
  const sizes = children.map(sizeOf);
  const places = children.map((child) => fixedPlace(child.place));
  const boxes: Box[] = [];
  const taken: Box[] = [];
  places.forEach((place, i) => {
    if (place !== null) taken.push((boxes[i] = { ...place, ...sizes[i]! }));
  });

  const free = places.flatMap((place, i) => (place === null ? [i] : []));
  const at = new Map(free.map((child, i) => [children[child]!.key, i]));
  const links = request.links.flatMap(([from, to]): [number, number][] => {
    const a = at.get(from);
    const b = at.get(to);
    return a === undefined || b === undefined || a === b ? [] : [[a, b]];
  });
  const freeSizes = free.map((i) => sizes[i]!);
  // A link to one placed by its place is a link too.
  const ends = new Set(request.links.flatMap(([from, to]) => (from === to ? [] : [from, to])));
  const linked = free.map((i) => ends.has(children[i]!.key));
  const byGrid = text(entry(request.params, "auto")) === "grid";
  const auto = byGrid ? grid(freeSizes) : automatic(freeSizes, linked, links);
  free.forEach((child, i) => {
    const at = { x: round(auto[i]!.x), y: round(auto[i]!.y) };
    taken.push((boxes[child] = settle({ ...at, ...sizes[child]! }, taken)));
  });

  if (boxes.length === 0) {
    const content = { width: roundUp(header.width), height: roundUp(header.height) };
    return { boxes, origin: { x: 0, y: content.height }, content };
  }
  const least = (pick: (box: Box) => number): number => boxes.reduce((m, box) => Math.min(m, pick(box)), 0);
  const most = (pick: (box: Box) => number): number => boxes.reduce((m, box) => Math.max(m, pick(box)), 0);
  // Sums of own coordinates are already multiples of 0.01: only the tail of the fraction is rounded; the header goes up.
  const origin = {
    x: round(PADDING - least((b) => b.x)),
    y: round(roundUp(header.height) + PADDING - least((b) => b.y)),
  };
  const content = {
    width: Math.max(roundUp(header.width), round(origin.x + most((b) => b.x + b.width) + PADDING)),
    height: round(origin.y + most((b) => b.y + b.height) + PADDING),
  };
  return { boxes, origin, content };
}

export const free: Layout = {
  childWidths: (batch) => batch.map((child) => side(child.size, "width") ?? child.defaultSize?.width ?? WIDTH),
  checkPlaces(batch) {
    const problems: Problem[] = [];
    batch.forEach(({ place, size }, index) => {
      if (place !== null && (fixedPlace(place) === null || !onlyKeys(place, ["x", "y"]))) {
        problems.push({ index, message: "place not understood: expected { x, y } with numbers" });
      } else if (
        size !== null &&
        (side(size, "width") === null || side(size, "height") === null || !onlyKeys(size, ["width", "height"]))
      ) {
        problems.push({ index, message: "size not understood: expected { width, height } with numbers greater than zero" });
      }
    });
    return problems;
  },
  arrange: (batch) => batch.map(arrange),
};
