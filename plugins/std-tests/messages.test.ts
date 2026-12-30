import { describe, expect, it } from "vitest";
import { declared } from "../std/plugins/messages.ts";
import source from "../std/plugins/messages/en.json?raw";

const catalog = JSON.parse(source) as Record<string, string>;

describe("std message catalog", () => {
  it("every declared key is in the English catalog with the same placeholders", () => {
    expect(Object.keys(catalog).sort()).toEqual(Object.keys(declared).sort());
    for (const [key, params] of Object.entries(declared)) {
      const used = new Set([...catalog[key]!.matchAll(/\{([A-Za-z][A-Za-z0-9_]*)\}/g)].map((m) => m[1]));
      expect([...used].sort(), key).toEqual([...params].sort());
    }
  });
});
