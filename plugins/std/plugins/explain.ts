// Explanation of a description in words: the rules are taken from params.
import type { ExplainAttribute, ExplainRequest, Explainer } from "@rol/plugin-api";
import { entry, text } from "./params.ts";
import { rules } from "./values.ts";

const values: Record<string, string> = {
  string: "any text",
  integer: "a whole number",
  number: "a number",
  boolean: "true or false",
  date: "a date as YYYY-MM-DD",
  choice: "one value from the list",
};

function attribute({ name, type, params }: ExplainAttribute): string {
  if (type === null) return `- ${name}: any value, optional`;
  const own = rules(type, params);
  const kind = `${type} (${values[type] ?? "a type of another plugin"})`;
  if (typeof own === "string") return `- ${name}: ${kind}; ${own}, so any value will get a finding`;
  const list = own.values.length > 0 ? `: ${own.values.join(", ")}` : "";
  return `- ${name}: ${kind}${list}; ${own.required ? "required" : "optional"}`;
}

function use({ slot, setting, name, params }: ExplainRequest["uses"][number]): string {
  if (slot === "layout") {
    const auto = text(entry(params, "auto")) === "grid"
      ? "in a grid"
      : "in layers along the links (layers), and in a grid when there are no links";
    return `- Layout ${name}: given places do not move, the other children are arranged ${auto}`;
  }
  if (slot === "route") {
    const how: Record<string, string> = {
      straight: "as a straight polyline",
      orthogonal: "at right angles",
      avoid: "at right angles around foreign elements",
    };
    return `- Route ${name}: the line goes ${how[name] ?? "by the rules of its plugin"}`;
  }
  if (slot === "view") return `- View ${name}: a card with the instance name and the description name`;
  return `- View setting ${setting}: type ${name}`;
}

export const explain: Explainer = {
  explain: (rol) =>
    [
      `## ${rol.name}`,
      ...(rol.attributes.length > 0 ? ["", "Attribute values:", "", ...rol.attributes.map(attribute)] : []),
      ...(rol.uses.length > 0 ? ["", "Display:", "", ...rol.uses.map(use)] : []),
      "",
    ].join("\n"),
};
