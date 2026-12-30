import { describe, expect, it } from "vitest";
import type { ExplainAttribute, ExplainRequest, Value } from "@rol/plugin-api";
import std from "../std/plugins/std.ts";
import readme from "../std/plugins/README.md?raw";
import { list, map, scalar } from "./support/inputs.ts";

const attribute = (name: string, type: string, params: Record<string, Value> | null): ExplainAttribute => ({
  group: "project", name, description: null, type, params: params === null ? null : map(params),
});

const request: ExplainRequest = {
  kind: "object",
  ref: "1111",
  name: "Service",
  description: "BUSINESS MEANING",
  attributes: [
    attribute("Code", "integer", { required: scalar("true") }),
    attribute("Environment", "choice", { values: list(scalar("dev-env"), scalar("prod-env")) }),
  ],
  uses: [
    { slot: "layout", setting: null, name: "free", params: map({ auto: scalar("grid") }) },
    { slot: "route", setting: null, name: "avoid", params: null },
    { slot: "view", setting: null, name: "card", params: null },
  ],
};

/** The explanation line about an attribute. */
const about = (text: string, name: string): string => text.split("\n").find((l) => l.includes(name)) ?? "";

describe("std explanation", () => {
  it("explain: the text names types, requiredness, layout and route", () => {
    const text = std.explain!.explain(request);
    expect(about(text, "Code")).toMatch(/integer|whole number/i);
    expect(about(text, "Code")).toMatch(/required/i);
    expect(about(text, "Code")).not.toMatch(/optional/i);
    expect(about(text, "Environment")).toMatch(/optional/i);
    expect(text).toContain("dev-env");
    expect(text).toContain("prod-env");
    for (const name of ["free", "avoid", "card"]) expect(text).toContain(name);
    expect(text).toMatch(/grid/i);
    expect(text).not.toContain("BUSINESS MEANING");

    const names = [
      ...Object.keys(std.valueTypes!), ...Object.keys(std.layouts!),
      ...Object.keys(std.routes!), ...Object.keys(std.views!),
    ];
    expect(names.sort()).toEqual([
      "avoid", "boolean", "card", "choice", "date", "free", "integer", "number", "orthogonal", "straight", "string",
    ]);
    for (const name of names) {
      expect(readme, `README section about ${name}`).toMatch(new RegExp(`^#{2,}[^\\n]*\\b${name}\\b`, "m"));
    }
    expect(std.api).toBe(1);
    expect(std.lineViews).toBeUndefined();
    expect(std.project).toBeUndefined();
  });
});
