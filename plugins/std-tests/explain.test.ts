import { describe, expect, it } from "vitest";
import type { ExplainAttribute, ExplainRequest, Message, Param, Value } from "@rol/plugin-api";
import std from "../std/plugins/std.ts";
import source from "../std/plugins/messages/en.json?raw";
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

const m = (key: string, params: Record<string, Param> = {}): Message => ({ key, params });

const catalog = JSON.parse(source) as Record<string, string>;

/** The rendering rule of plugin-api.md, "Messages": one pass, a message recursively, a list joined. */
const render = (param: Param): string => {
  if (typeof param === "string") return param;
  if (Array.isArray(param)) return param.map(render).join(", ");
  return catalog[param.key]!.replace(/\{([A-Za-z][A-Za-z0-9_]*)\}/g, (written, name: string) =>
    Object.hasOwn(param.params, name) ? render(param.params[name]!) : written);
};

describe("std explanation", () => {
  it("explain: keys name types, requiredness, layout and route", () => {
    expect(std.explain!.explain(request)).toEqual([
      m("explain.title", { name: "Service" }),
      m("explain.attributes"),
      m("explain.attribute", {
        name: "Code", type: "integer", kind: m("explain.kind.integer"), requiredness: m("explain.required"),
      }),
      m("explain.attribute-list", {
        name: "Environment", type: "choice", kind: m("explain.kind.choice"),
        values: ["dev-env", "prod-env"], requiredness: m("explain.optional"),
      }),
      m("explain.display"),
      m("explain.layout", { name: "free", auto: m("explain.auto-grid") }),
      m("explain.route", { name: "avoid", how: m("explain.route.avoid") }),
      m("explain.view", { name: "card" }),
    ]);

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

  it("explain: the English text", () => {
    expect(std.explain!.explain(request).map(render).join("\n")).toBe([
      "## Service",
      "",
      "Attribute values:",
      "",
      "- Code: integer (a whole number); required",
      "- Environment: choice (one value from the list): dev-env, prod-env; optional",
      "",
      "Display:",
      "",
      "- Layout free: given places do not move, the other children are arranged in a grid",
      "- Route avoid: the line goes at right angles around foreign elements",
      "- View card: a card with the instance name and the description name",
    ].join("\n"));
  });

  it("explain: foreign and broken types, settings, an empty description", () => {
    const lines = std.explain!.explain({
      ...request,
      attributes: [
        attribute("A", "constructor", null),
        attribute("B", "choice", null),
        { group: "project", name: "C", description: null, type: null, params: null },
      ],
      uses: [{ slot: "setting", setting: "color", name: "string", params: null }],
    });
    expect(lines).toContainEqual(m("explain.attribute", {
      name: "A", type: "constructor", kind: m("explain.kind.other"), requiredness: m("explain.optional"),
    }));
    expect(lines).toContainEqual(m("explain.attribute-broken", {
      name: "B", type: "choice", kind: m("explain.kind.choice"), problem: m("params.choice-values"),
    }));
    expect(lines).toContainEqual(m("explain.attribute-untyped", { name: "C" }));
    expect(lines).toContainEqual(m("explain.setting", { setting: "color", type: "string" }));

    expect(std.explain!.explain({ ...request, attributes: [], uses: [] }))
      .toEqual([m("explain.title", { name: "Service" })]);
  });
});
