import { describe, expect, it } from "vitest";
import std from "../std/plugins/std.ts";
import { scalar, viewContent, viewItem } from "./support/inputs.ts";

const card = () => std.views!.card!;

describe("card view", () => {
  it("card view: names are wrapped, HTML has no attribute values", () => {
    const short = viewContent("API");
    // Non-Latin letters on purpose: the width estimate counts characters, not bytes.
    const long = viewContent("é".repeat(80));
    const lines = viewContent("a\n".repeat(9) + "a");
    const wide = viewContent("é".repeat(80), { width: 400 });
    const [shortSize, longSize, linesSize, wideSize] = card().measure([short, long, lines, wide]);

    expect(shortSize!.width).toBe(160);
    expect(longSize!.width).toBe(160);
    expect(wideSize!.width).toBe(400);
    // Upper estimate: a character is at most 20 wide, a line is 20; at 160 a line takes at most 8 characters.
    expect(longSize!.height).toBeGreaterThanOrEqual(Math.ceil(80 / 8) * 20);
    expect(linesSize!.height).toBeGreaterThanOrEqual(10 * 20);
    expect(wideSize!.height).toBeGreaterThanOrEqual(Math.ceil(80 / 20) * 20);
    expect(longSize!.height).toBeGreaterThan(shortSize!.height);
    expect(wideSize!.height).toBeLessThan(longSize!.height);

    // Unicode line separators are the same line breaks the core counts.
    for (const code of [0x2028, 0x2029, 0x85, 0x0b, 0x0c]) {
      const [split] = card().measure([viewContent(["A", "B", "C", "D"].join(String.fromCharCode(code)))]);
      expect(split!.height, `U+${code.toString(16)}`).toBeGreaterThanOrEqual(5 * 20);
    }

    const css = card().css;
    expect(css).toMatch(/line-break:\s*anywhere/);
    expect(css).toMatch(/white-space:\s*pre-wrap/);
    expect(css).toMatch(/tab-size:\s*1\b/);
    expect(css).not.toMatch(/ellipsis|line-clamp|overflow:\s*(hidden|clip)/);

    const unsafe = viewContent(`<img src=x onerror="a()"> & 'name'`, {
      typeName: "<script>type</script>",
      attributes: { project: { secret: scalar("SECRET-ATTRIBUTE") } },
      settings: { note: scalar("SECRET-SETTING") },
    });
    const [html, full] = card().render([viewItem(unsafe, 160, 200), viewItem(long, 160, longSize!.height)]);
    expect(html).not.toMatch(/<img|<script/);
    expect(html).toContain("&lt;img");
    expect(html).toContain("&lt;script&gt;type");
    expect(html).toContain("&amp;");
    expect(html).not.toContain("SECRET");
    expect(full).toContain(long.name);
    expect(full).toContain("Service");
  });
});
