// Прямые и прямоугольные линии: общая геометрия маршрутов.
import type { Box, Point, Route, RouteLine, RouteRequest } from "@rol/plugin-api";
import { round } from "./params.ts";

const SPREAD = 16;
const LOOP = 24;

export interface Ends {
  line: RouteLine;
  from: Box;
  to: Box;
  /** Начало и конец внутри своих элементов; у соседних линий одной пары сдвинуты. */
  start: Point;
  end: Point;
  /** Номер линии среди линий той же пары. */
  rank: number;
}

const center = (box: Box): Point => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

export function ends(request: RouteRequest): Ends[] {
  const boxes = new Map(request.boxes.map((item) => [item.key, item.box]));
  const pair = (line: RouteLine): string => JSON.stringify([line.from, line.to].sort());
  const count = new Map<string, number>();
  for (const line of request.lines) count.set(pair(line), (count.get(pair(line)) ?? 0) + 1);
  const used = new Map<string, number>();
  return request.lines.map((line) => {
    const key = pair(line);
    const rank = used.get(key) ?? 0;
    used.set(key, rank + 1);
    const from = boxes.get(line.from)!;
    const to = boxes.get(line.to)!;
    // Сдвиг поперёк направления пары, одного и того же для обоих порядков концов.
    const [a, b] = line.from < line.to ? [center(from), center(to)] : [center(to), center(from)];
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const room = Math.min(from.width, from.height, to.width, to.height) * 0.8;
    const offset = (rank - (count.get(key)! - 1) / 2) * Math.min(SPREAD, room / count.get(key)!);
    const shift = (p: Point): Point => ({
      x: p.x - ((b.y - a.y) / length) * offset,
      y: p.y + ((b.x - a.x) / length) * offset,
    });
    return { line, from, to, rank, start: shift(center(from)), end: shift(center(to)) };
  });
}

/** Петля Relation с самим собой: справа и сверху элемента. */
export function loop(box: Box, bends: Point[], rank: number): Point[] {
  const out = LOOP * (rank + 1);
  const { x, y } = center(box);
  const right = box.x + box.width;
  if (bends.length > 0) return rectangular([{ x, y }, ...bends, { x, y }], box, box, bends);
  return rounded([
    { x: right, y },
    { x: right + out, y },
    { x: right + out, y: box.y - out },
    { x, y: box.y - out },
    { x, y: box.y },
  ]);
}

const inside = (p: Point, box: Box): boolean =>
  p.x >= box.x && p.x <= box.x + box.width && p.y >= box.y && p.y <= box.y + box.height;

/** Точка выхода отрезка из элемента: from внутри, to снаружи. */
function exit(from: Point, to: Point, box: Box): Point {
  const along = (start: number, stop: number, low: number, high: number): number =>
    stop > high ? (high - start) / (stop - start) : stop < low ? (low - start) / (stop - start) : 1;
  const t = Math.min(
    along(from.x, to.x, box.x, box.x + box.width),
    along(from.y, to.y, box.y, box.y + box.height),
  );
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
}

const isBend = (p: Point, bends: Point[]): boolean => bends.some((b) => b.x === p.x && b.y === p.y);

/** Убирает участок от начала ломаной до границы элемента; точка изгиба внутри него остаётся. */
function trim(points: Point[], box: Box, bends: Point[]): Point[] {
  const first = points.findIndex((p) => !inside(p, box));
  if (first <= 0) return points;
  const bend = points.findIndex((p) => isBend(p, bends));
  if (bend >= 0 && bend < first) return points.slice(bend);
  return [exit(points[first - 1]!, points[first]!, box), ...points.slice(first)];
}

/** Обрезает по границам концов и округляет; точек всегда не меньше двух, даже у совпавших концов. */
export function clip(points: Point[], from: Box, to: Box, bends: Point[]): Point[] {
  const cut = trim(trim(points, from, bends).reverse(), to, bends).reverse();
  return rounded(cut.length < 2 ? [cut[0]!, cut[0]!] : cut);
}

const rounded = (points: Point[]): Point[] => points.map((p) => ({ x: round(p.x), y: round(p.y) }));

/** Убирает повторы и лишние точки прямого участка; точки изгиба автора остаются. */
function tidy(points: Point[], bends: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    const last = out.at(-1);
    if (last !== undefined && last.x === p.x && last.y === p.y) continue;
    const before = out.at(-2);
    if (before !== undefined && !isBend(last!, bends)) {
      const straight = (before.x === last!.x && last!.x === p.x) || (before.y === last!.y && last!.y === p.y);
      if (straight) out.pop();
    }
    out.push(p);
  }
  return out;
}

/** Идут ли два участка под прямыми углами в противоположные стороны. */
const reverses = (a: Point, b: Point, c: Point): boolean => (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) < 0;

/** Ломаная под прямыми углами через точки по порядку, обрезанная по границам концов. */
export function rectangular(way: Point[], from: Box, to: Box, bends: Point[]): Point[] {
  const points: Point[] = [way[0]!];
  // Угол крайнего участка внутри конца срезался бы вместе со сдвигом соседних линий пары.
  const hidden = (corner: Point, i: number): boolean =>
    from !== to && ((i === 1 && inside(corner, from)) || (i === way.length - 1 && inside(corner, to)));
  for (let i = 1; i < way.length; i++) {
    const a = way[i - 1]!;
    const b = way[i]!;
    if (a.x !== b.x && a.y !== b.y) {
      if (way.length === 2 && Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)) {
        points.push({ x: (a.x + b.x) / 2, y: a.y }, { x: (a.x + b.x) / 2, y: b.y });
      } else if (way.length === 2) {
        points.push({ x: a.x, y: (a.y + b.y) / 2 }, { x: b.x, y: (a.y + b.y) / 2 });
      } else {
        const corner = { x: b.x, y: a.y };
        const other = { x: a.x, y: b.y };
        // Другой угол не годится, если линия пошла бы назад по соседнему участку.
        const back =
          (i > 1 && reverses(points.at(-2)!, a, other)) ||
          (i < way.length - 1 && reverses(other, b, { x: way[i + 1]!.x, y: b.y }));
        points.push(hidden(corner, i) && !back ? other : corner);
      }
    }
    points.push(b);
  }
  return clip(tidy(points, bends), from, to, bends);
}

export const straight: Route = {
  route: (request) =>
    ends(request).map(({ line, from, to, start, end, rank }) => {
      if (line.from === line.to && line.bends.length === 0) return loop(from, [], rank);
      return clip([start, ...line.bends, end], from, to, line.bends);
    }),
};

/**
 * Точки, через которые идёт маршрут под прямыми углами. Если изгибы лежат в обоих концах, всё видимое находится между
 * ними и у линий пары совпало бы: там участок сдвинут так же, как концы, а изгибы по-прежнему проходятся.
 */
export function waypoints({ line, from, to, start, end }: Ends): Point[] {
  const { bends } = line;
  const plain = [start, ...bends, end];
  if (line.from === line.to || bends.length < 2 || !inside(bends[0]!, from) || !inside(bends.at(-1)!, to)) return plain;
  const middle = center(from);
  const shift = { x: start.x - middle.x, y: start.y - middle.y };
  // Первый участок, который выходит из начала и не идёт вдоль самого сдвига.
  const next = bends.findIndex((bend, i) =>
    i > 0 && !inside(bend, from) && (bend.x - bends[i - 1]!.x) * shift.y !== (bend.y - bends[i - 1]!.y) * shift.x);
  if (next < 0) return plain;
  const moved = (p: Point): Point => ({ x: p.x + shift.x, y: p.y + shift.y });
  return [start, ...bends.slice(0, next), moved(bends[next - 1]!), moved(bends[next]!), ...bends.slice(next), end];
}

export const orthogonalLine = (ofLine: Ends): Point[] => {
  const { line, from, to, rank } = ofLine;
  return line.from === line.to
    ? loop(from, line.bends, rank)
    : rectangular(waypoints(ofLine), from, to, line.bends);
};

export const orthogonal: Route = { route: (request) => ends(request).map(orthogonalLine) };
