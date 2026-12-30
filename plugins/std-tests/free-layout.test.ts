import { describe, expect, it } from "vitest";
import type { Box, LayoutRequest, LayoutResult } from "@rol/plugin-api";
import std from "../std/plugins/std.ts";
import { child, layoutRequest, map, place, scalar, size } from "./support/inputs.ts";

const arrange = (request: LayoutRequest): LayoutResult => std.layouts!.free!.arrange([request])[0]!;

const overlap = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

function expectNoOverlap(boxes: Box[]): void {
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(overlap(a, b)).toBe(false)));
}

/** Centers go strictly ascending along one of the axes: layers in the order of ends. */
function expectLayers(boxes: Box[]): void {
  const along = (center: (b: Box) => number): boolean =>
    boxes.every((b, i) => i === 0 || center(b) > center(boxes[i - 1]!));
  expect(along((b) => b.x + b.width / 2) || along((b) => b.y + b.height / 2), JSON.stringify(boxes)).toBe(true);
}

describe("free layout", () => {
  it("free layout: given places do not move, the rest are arranged", () => {
    const chain = [child("a"), child("b"), child("c")];
    const links: [string, string][] = [["a", "b"], ["b", "c"]];
    const layered = arrange(layoutRequest(chain, links));
    expectLayers(layered.boxes);
    expectNoOverlap(layered.boxes);
    expect(layered.boxes.map((b) => [b.width, b.height])).toEqual([[160, 64], [160, 64], [160, 64]]);

    // The cycle is broken at the last link: the layers are the same as for a chain.
    const ring = arrange(layoutRequest(chain, [...links, ["c", "a"]]));
    expect(ring.boxes).toEqual(layered.boxes);

    const grid = arrange(layoutRequest(Array.from({ length: 9 }, (_, i) => child(`n${i}`))));
    expectNoOverlap(grid.boxes);
    expect(new Set(grid.boxes.map((b) => b.x)).size).toBeGreaterThan(1);
    expect(new Set(grid.boxes.map((b) => b.y)).size).toBeGreaterThan(1);

    const forcedGrid = arrange(layoutRequest(chain, links, map({ auto: scalar("grid") })));
    expect(forcedGrid.boxes).toEqual(arrange(layoutRequest(chain)).boxes);

    // Objects without links are put in a grid even when the neighbours have links.
    const mixed = arrange(layoutRequest(
      [child("a"), child("b"), child("c"), child("d"), child("e"), child("f")], [["a", "b"]],
    ));
    const [first, second, ...alone] = mixed.boxes;
    expectLayers([first!, second!]);
    expectNoOverlap(mixed.boxes);
    expect(new Set(alone.map((b) => b.x)).size).toBe(2);
    expect(new Set(alone.map((b) => b.y)).size).toBe(2);

    // Coordinates with a step of 0.01; the content is not cut by that.
    const rounded = arrange(layoutRequest([
      child("a", { place: place(1.234, 2.345678) }),
      child("b", { content: { width: 200.001, height: 70.004 } }),
    ]));
    expect(rounded.boxes[0]!.x).toBe(1.23);
    expect(rounded.boxes[0]!.y).toBe(2.35);
    expect([rounded.boxes[1]!.width, rounded.boxes[1]!.height]).toEqual([200.01, 70.01]);

    // A given place does not move, even if another would have taken it; an occupied one is avoided.
    const taken = layered.boxes[0]!;
    const placed = arrange(layoutRequest(
      [child("a"), child("b"), child("c"), child("fixed", { place: place(taken.x, taken.y) })], links,
    ));
    expect([placed.boxes[3]!.x, placed.boxes[3]!.y]).toEqual([taken.x, taken.y]);
    expectNoOverlap(placed.boxes);
    const far = arrange(layoutRequest([child("a", { place: place(700, 500) }), child("b")]));
    expect([far.boxes[0]!.x, far.boxes[0]!.y]).toEqual([700, 500]);

    const sized = arrange(layoutRequest([
      child("byDefault", { defaultSize: { width: 200, height: 100 } }),
      child("byAuthor", { defaultSize: { width: 200, height: 100 }, size: size(300, 120) }),
      child("content", { size: size(10, 10), content: { width: 250, height: 90 } }),
    ]));
    expect(sized.boxes.map((b) => [b.width, b.height])).toEqual([[200, 100], [300, 120], [250, 90]]);

    // The parent's room holds all children.
    for (const result of [layered, grid, placed, far, sized]) {
      for (const b of result.boxes) {
        expect(result.origin.x + b.x).toBeGreaterThanOrEqual(0);
        expect(result.origin.y + b.y).toBeGreaterThanOrEqual(0);
        expect(result.origin.x + b.x + b.width).toBeLessThanOrEqual(result.content.width);
        expect(result.origin.y + b.y + b.height).toBeLessThanOrEqual(result.content.height);
      }
    }

    // Width before measuring: the author's, the description's, 160.
    expect(std.layouts!.free!.childWidths([
      { size: size(300, 120), defaultSize: { width: 200, height: 100 }, params: null },
      { size: null, defaultSize: { width: 200, height: 100 }, params: null },
      { size: null, defaultSize: null, params: null },
    ])).toEqual([300, 200, 160]);

    const problems = std.layouts!.free!.checkPlaces([
      { place: place(1, 2), size: size(10, 10), params: null },
      { place: scalar("left"), size: null, params: null },
      // Parameters of another layout next to understood ones are a warning too.
      { place: map({ x: scalar("1"), y: scalar("2"), lane: scalar("3") }), size: null, params: null },
      { place: null, size: map({ width: scalar("10"), height: scalar("10"), span: scalar("2") }), params: null },
    ]);
    expect(problems.map((p) => p.index)).toEqual([1, 2, 3]);
    expect(problems.map((p) => p.message.key)).toEqual(["place.invalid", "place.invalid", "size.invalid"]);
  });

  it("free layout: an empty container and extreme numbers", () => {
    // Empty container: the origin coordinate also has a step of 0.01, the header is not cut.
    const empty = arrange({ ...layoutRequest([]), header: { width: 160, height: 64.234 } });
    expect(empty.origin).toEqual({ x: 0, y: 64.24 });
    expect(empty.content).toEqual({ width: 160, height: 64.24 });

    // The smallest excess of the content is not cut off.
    const [tight] = arrange(layoutRequest([child("a", { content: { width: 160.000000001, height: 64 } })])).boxes;
    expect([tight!.width, tight!.height]).toEqual([160.01, 64]);
    const [finest] = arrange(layoutRequest([
      child("a", { content: { width: 160.0000000000001, height: 64.00000000000001 } }),
    ])).boxes;
    expect([finest!.width, finest!.height]).toEqual([160.01, 64.01]);
    const wide = arrange({ ...layoutRequest([]), header: { width: 500.0000000000001, height: 64 } });
    expect(wide.content.width).toBe(500.01);
    const titled = arrange({ ...layoutRequest([child("a")]), header: { width: 500.0000000000001, height: 24 } });
    expect(titled.content.width).toBe(500.01);
    // The step is not added to sums of std's own coordinates.
    const summed = arrange(layoutRequest([child("a", { place: place(0.1, 0), size: size(200.2, 64) })]));
    expect(summed.content.width).toBe(232.3);

    // Any finite number above zero is understood, and the box is not smaller than the given one.
    const sizes = [
      5e-324, 0.000001, 160.0000000000001, 90071992547409.93, 100000000000000, 123456789012345.67,
      1000000000000001, 1e307, Number.MAX_VALUE,
    ];
    for (const written of sizes) {
      const authored = { place: place(0, 0), size: size(written, written), params: null };
      expect(std.layouts!.free!.checkPlaces([authored]), String(written)).toEqual([]);
      const [sized] = arrange(layoutRequest([child("a", authored)])).boxes;
      expect(sized!.width, String(written)).toBeGreaterThanOrEqual(written);
      expect(sized!.height, String(written)).toBeGreaterThanOrEqual(written);
      // A whole number stays itself.
      if (Number.isInteger(written) && written > 160) expect([sized!.width, sized!.height]).toEqual([written, written]);
    }

    // Extreme numbers in places and sums do not take the answer beyond finite ones.
    const far = { place: place(1e307, -1e15), size: null, params: null };
    expect(std.layouts!.free!.checkPlaces([far])).toEqual([]);
    const [placed] = arrange(layoutRequest([child("a", far)])).boxes;
    expect([placed!.x, placed!.y]).toEqual([1e307, -1e15]);
    const widest = size(Number.MAX_VALUE, Number.MAX_VALUE);
    const corner = place(Number.MAX_VALUE, Number.MAX_VALUE);
    const extreme = arrange(layoutRequest([
      child("a", { place: corner, size: widest }), child("b", { size: widest }), child("c", { size: widest }),
      child("d", { size: widest }), child("e", { size: widest }),
    ], [["b", "c"]]));
    const answered = [...extreme.boxes, extreme.origin, extreme.content].flatMap((part) => Object.values(part));
    expect(answered.filter((value) => !Number.isFinite(value))).toEqual([]);

    // A non-number, not above zero or not finite is not understood: a finding and the default size.
    const invalid = ["abc", "0", "-1", "1e400"].map((written) => ({
      place: null, size: map({ width: scalar(written), height: scalar("64") }), params: null,
    }));
    expect(std.layouts!.free!.checkPlaces(invalid).map((p) => p.index)).toEqual([0, 1, 2, 3]);
    const widths = arrange(layoutRequest(invalid.map((over, n) => child(`n${n}`, over)))).boxes.map((b) => b.width);
    expect(widths).toEqual([160, 160, 160, 160]);

    // An extreme size from a description does not make the answer non-numeric.
    const described = arrange(layoutRequest([child("a", { defaultSize: { width: 1e307, height: 64 } })]));
    expect(Number.isFinite(described.boxes[0]!.width)).toBe(true);
    expect(Number.isFinite(described.content.width)).toBe(true);
  });

  it("free layout: an occupied place is not given out at the edge of finite numbers", () => {
    const at = (x: number, y: number, width: number, height: number) => ({ place: place(x, y), size: size(width, height) });
    const answer = (children: ReturnType<typeof child>[]): Box[] => {
      const result = arrange(layoutRequest(children));
      const numbers = [...result.boxes, result.origin, result.content].flatMap((part) => Object.values(part));
      expect(numbers.filter((value) => !Number.isFinite(value))).toEqual([]);
      expectNoOverlap(result.boxes);
      return result.boxes;
    };

    // The bottom of the occupied box went beyond finite numbers: a place is searched along the other axis, the author's does not move.
    const [fixed, moved] = answer([
      child("a", at(0, 1e308, 160, 1e308)), child("b", { size: size(160, 1.5e308) }),
    ]);
    expect(fixed).toEqual({ x: 0, y: 1e308, width: 160, height: 1e308 });
    expect(moved).toEqual({ x: 200, y: 0, width: 160, height: 1.5e308 });

    // The same when the right edge went beyond finite numbers.
    answer([child("a", at(1e308, 0, 1e308, 160)), child("b", { size: size(1.5e308, 160) })]);

    // Several occupied large boxes are all passed.
    const past = answer([
      child("a", at(0, 1e308, 160, 1e308)), child("c", at(200, 1e308, 160, 1e308)),
      child("d", at(400, 1e308, 160, 1e308)), child("b", { size: size(160, 1.5e308) }),
    ]);
    expect(past[3]).toEqual({ x: 600, y: 0, width: 160, height: 1.5e308 });

    // Down and right are beyond finite numbers: there is free room on the other side.
    const [, back] = answer([
      child("a", at(1e308, 1e308, 1e308, 1e308)), child("b", { size: size(1.5e308, 1.5e308) }),
    ]);
    expect([back!.width, back!.height]).toEqual([1.5e308, 1.5e308]);

    // Under a very tall box a height of 64 is indistinguishable: such a place would merge two boxes into one.
    const beside = answer([child("a", at(0, 0, 1000, 1e308)), child("b"), child("c"), child("d"), child("e")]);
    expect(new Set(beside.map((b) => `${b.x} ${b.y}`)).size).toBe(5);
  });
});
