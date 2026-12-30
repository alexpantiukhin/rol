import { describe, expect, it } from "vitest";
import std from "../std/plugins/std.ts";
import { scalar, viewContent, viewItem } from "./support/inputs.ts";

const card = () => std.views!.card!;

describe("вид card", () => {
  it("card view: имена перенесены, HTML без значений атрибутов", () => {
    const short = viewContent("API");
    const long = viewContent("ы".repeat(80));
    const lines = viewContent("a\n".repeat(9) + "a");
    const wide = viewContent("ы".repeat(80), { width: 400 });
    const [shortSize, longSize, linesSize, wideSize] = card().measure([short, long, lines, wide]);

    expect(shortSize!.width).toBe(160);
    expect(longSize!.width).toBe(160);
    expect(wideSize!.width).toBe(400);
    // Верхняя оценка: знак не шире 20, строка 20 — при 160 в строку входит не больше 8 знаков.
    expect(longSize!.height).toBeGreaterThanOrEqual(Math.ceil(80 / 8) * 20);
    expect(linesSize!.height).toBeGreaterThanOrEqual(10 * 20);
    expect(wideSize!.height).toBeGreaterThanOrEqual(Math.ceil(80 / 20) * 20);
    expect(longSize!.height).toBeGreaterThan(shortSize!.height);
    expect(wideSize!.height).toBeLessThan(longSize!.height);

    // Разделители строк Unicode — те же переносы, что считает ядро.
    for (const code of [0x2028, 0x2029, 0x85, 0x0b, 0x0c]) {
      const [split] = card().measure([viewContent(["А", "Б", "В", "Г"].join(String.fromCharCode(code)))]);
      expect(split!.height, `U+${code.toString(16)}`).toBeGreaterThanOrEqual(5 * 20);
    }

    const css = card().css;
    expect(css).toMatch(/line-break:\s*anywhere/);
    expect(css).toMatch(/white-space:\s*pre-wrap/);
    expect(css).toMatch(/tab-size:\s*1\b/);
    expect(css).not.toMatch(/ellipsis|line-clamp|overflow:\s*(hidden|clip)/);

    const unsafe = viewContent(`<img src=x onerror="a()"> & 'имя'`, {
      typeName: "<script>тип</script>",
      attributes: { project: { secret: scalar("SECRET-ATTRIBUTE") } },
      settings: { note: scalar("SECRET-SETTING") },
    });
    const [html, full] = card().render([viewItem(unsafe, 160, 200), viewItem(long, 160, longSize!.height)]);
    expect(html).not.toMatch(/<img|<script/);
    expect(html).toContain("&lt;img");
    expect(html).toContain("&lt;script&gt;тип");
    expect(html).toContain("&amp;");
    expect(html).not.toContain("SECRET");
    expect(full).toContain(long.name);
    expect(full).toContain("Сервис");
  });
});
