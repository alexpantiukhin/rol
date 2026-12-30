import { describe, expect, it } from "vitest";
import type { Box, Point, RouteRequest } from "@rol/plugin-api";
import std from "../std/plugins/std.ts";
import { box, line, routeRequest } from "./support/inputs.ts";

const route = (name: string, request: RouteRequest): Point[][] => std.routes![name]!.route(request);

const onBorderOrInside = (p: Point, b: Box): boolean =>
  p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height;

const outside = (p: Point, b: Box): boolean => !onBorderOrInside(p, b);

const orthogonal = (points: Point[]): boolean =>
  points.every((p, i) => i === 0 || p.x === points[i - 1]!.x || p.y === points[i - 1]!.y);

/** Whether the polyline goes through the inside of a rectangle. */
function crosses(points: Point[], b: Box): boolean {
  return points.slice(1).some((end, i) => {
    const start = points[i]!;
    for (let step = 1; step < 200; step++) {
      const x = start.x + ((end.x - start.x) * step) / 200;
      const y = start.y + ((end.y - start.y) * step) / 200;
      if (x > b.x && x < b.x + b.width && y > b.y && y < b.y + b.height) return true;
    }
    return false;
  });
}

const a = box(0, 0);
const b = box(400, 0);
const wall = box(200, -60, 60, 180);

describe("std routes", () => {
  it("routes: lines of a pair side by side, a loop and obstacle avoidance", () => {
    for (const name of ["straight", "orthogonal", "avoid"]) {
      const [only] = route(name, routeRequest({ a, b }, [line("1", "a", "b")]));
      expect(only!.length, name).toBeGreaterThanOrEqual(2);
      expect(onBorderOrInside(only![0]!, a), name).toBe(true);
      expect(onBorderOrInside(only!.at(-1)!, b), name).toBe(true);
      if (name !== "straight") expect(orthogonal(only!), name).toBe(true);

      const pair = route(name, routeRequest({ a, b }, [line("1", "a", "b"), line("2", "b", "a")]));
      expect(pair).toHaveLength(2);
      expect(pair[0], name).not.toEqual([...pair[1]!].reverse());

      const [loop] = route(name, routeRequest({ a }, [line("1", "a", "a")]));
      expect(loop!.length, name).toBeGreaterThanOrEqual(3);
      expect(onBorderOrInside(loop![0]!, a), name).toBe(true);
      expect(onBorderOrInside(loop!.at(-1)!, a), name).toBe(true);
      expect(loop!.some((p) => outside(p, a)), name).toBe(true);

      // Bend points are passed in order, the mode applies between them.
      const bends = [{ x: 150, y: 200 }, { x: 300, y: 220 }];
      const [bent] = route(name, routeRequest({ a, b }, [line("1", "a", "b", { bends })]));
      const at = bends.map((bend) => bent!.findIndex((p) => p.x === bend.x && p.y === bend.y));
      expect(at[0], name).toBeGreaterThan(0);
      expect(at[1], name).toBeGreaterThan(at[0]!);
      if (name !== "straight") expect(orthogonal(bent!), name).toBe(true);
    }

    const straight = route("straight", routeRequest({ a, b }, [line("1", "a", "b")]))[0]!;
    expect(straight).toHaveLength(2);

    const blocked = routeRequest({ a, b, wall }, [line("1", "a", "b")]);
    const [around] = route("avoid", blocked);
    expect(orthogonal(around!)).toBe(true);
    expect(crosses(around!, wall)).toBe(false);

    // The container of an end is not an obstacle, a foreign element inside it is.
    const container = box(-40, -100, 340, 260);
    const inner = box(120, -40, 40, 140);
    const [out] = route("avoid", routeRequest(
      { container, a, inner, b }, [line("1", "a", "b")], { a: "container", inner: "container" },
    ));
    expect(orthogonal(out!)).toBe(true);
    expect(crosses(out!, inner)).toBe(false);
    expect(onBorderOrInside(out!.at(-1)!, b)).toBe(true);

    // The step limit per line is exhausted: right angles without a detour. The same set with two
    // bends is gone around completely, with twelve there are not enough steps for all segments.
    const field: Record<string, Box> = { a: box(0, 0), b: box(1000, 0) };
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 7; j++) field[`o${i}-${j}`] = box(150 + i * 140 + j * 7, -300 + j * 80 + i * 5, 60, 40);
    }
    const obstacles = Object.entries(field).filter(([key]) => key.startsWith("o")).map(([, b]) => b);
    const zigzag = (count: number): RouteRequest => {
      const bends = Array.from({ length: count }, (_, k) =>
        k % 2 ? { x: 900, y: -330 + k } : { x: 120, y: 360 - k });
      return routeRequest(field, [line("1", "a", "b", { bends })]);
    };
    const [within] = route("avoid", zigzag(2));
    expect(obstacles.some((b) => crosses(within!, b))).toBe(false);
    const [limited] = route("avoid", zigzag(12));
    expect(orthogonal(limited!)).toBe(true);
    expect(obstacles.some((b) => crosses(limited!, b))).toBe(true);
    expect(limited).toEqual(route("orthogonal", zigzag(12))[0]);
  });

  it("routes: coinciding ends, a bend inside an end, a loop with bends and a pair with common bends", () => {
    for (const name of ["straight", "orthogonal", "avoid"]) {
      // Two Objects in one place: the line still has two points or more.
      const [same] = route(name, routeRequest({ a, c: box(0, 0) }, [line("1", "a", "c")]));
      expect(same!.length, name).toBeGreaterThanOrEqual(2);

      // A bend point inside the end of a line is not lost.
      const [inner] = route(name, routeRequest({ a, b }, [line("1", "a", "b", { bends: [{ x: 70, y: 10 }] })]));
      expect(inner, name).toContainEqual({ x: 70, y: 10 });
      expect(onBorderOrInside(inner!.at(-1)!, b), name).toBe(true);

      // The same bends for two Relations of a pair: the ends of the lines still go side by side.
      const bends = [{ x: 150, y: 30 }, { x: 350, y: 30 }];
      const [first, second] = route(name, routeRequest(
        { a, b }, [line("1", "a", "b", { bends }), line("2", "a", "b", { bends })],
      ));
      expect(first![0], name).not.toEqual(second![0]);
      expect(first!.at(-1), name).not.toEqual(second!.at(-1));

      // Bends in the centers of both ends: the visible part between them still diverges.
      const centers = [{ x: 50, y: 30 }, { x: 450, y: 30 }];
      const centered = route(name, routeRequest(
        { a, b }, [line("1", "a", "b", { bends: centers }), line("2", "a", "b", { bends: centers })],
      ));
      for (const points of centered) {
        for (const bend of centers) expect(points, name).toContainEqual(bend);
      }
      // Between bends the straight mode gives one segment: there is nothing to separate the lines with.
      if (name !== "straight") {
        for (const points of centered) expect(orthogonal(points), name).toBe(true);
        expect(centered[0], name).not.toEqual(centered[1]);
      }
    }

    // The last segment enters a tall end from the side and does not go back along the previous one.
    const turned = routeRequest(
      { a, tall: box(600, 80, 160, 200) },
      [line("1", "a", "tall", { bends: [{ x: 300, y: 30 }, { x: 300, y: 220 }] })],
    );
    expect(route("orthogonal", turned)[0]).toEqual(
      [{ x: 100, y: 30 }, { x: 300, y: 30 }, { x: 300, y: 220 }, { x: 600, y: 220 }],
    );

    // Loop segments between bend points also go around a foreign element.
    const obstacle = box(150, 60, 60, 40);
    const bends = [{ x: 180, y: 30 }, { x: 180, y: 130 }];
    const [loop] = route("avoid", routeRequest({ a, obstacle }, [line("1", "a", "a", { bends })]));
    expect(orthogonal(loop!)).toBe(true);
    expect(crosses(loop!, obstacle)).toBe(false);
    for (const bend of bends) expect(loop).toContainEqual(bend);
  });

  it("routes: coordinates with a step of 0.01 and a distant element does not interfere", () => {
    // std rounds coordinates to 0.01.
    const slanted = routeRequest({ a, b: box(401, 173) }, [line("1", "a", "b")]);
    for (const name of ["straight", "orthogonal", "avoid"]) {
      for (const p of route(name, slanted)[0]!) {
        expect([p.x, p.y], name).toEqual([Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100]);
      }
    }

    // An element at a very large coordinate: the route is built, and it is the same as without it.
    const blocked = routeRequest({ a, b, wall }, [line("1", "a", "b")]);
    const far = routeRequest({ a, b, wall, far: box(1e20, 0) }, [line("1", "a", "b")]);
    expect(route("avoid", far)).toEqual(route("avoid", blocked));
  });
});
