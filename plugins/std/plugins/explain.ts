// Explanation of a description in words: the rules are taken from params.
import type { ExplainAttribute, ExplainRequest, Explainer, Message } from "@rol/plugin-api";
import { message } from "./messages.ts";
import { entry, text } from "./params.ts";
import { rules } from "./values.ts";

const kinds: Record<string, Message> = {
  string: message("explain.kind.string", {}),
  integer: message("explain.kind.integer", {}),
  number: message("explain.kind.number", {}),
  boolean: message("explain.kind.boolean", {}),
  date: message("explain.kind.date", {}),
  choice: message("explain.kind.choice", {}),
};

const ways: Record<string, Message> = {
  straight: message("explain.route.straight", {}),
  orthogonal: message("explain.route.orthogonal", {}),
  avoid: message("explain.route.avoid", {}),
};

/** A name of another plugin may coincide with a member of every object, such as "constructor". */
const known = (table: Record<string, Message>, name: string, other: Message): Message =>
  Object.hasOwn(table, name) ? table[name]! : other;

function attribute({ name, type, params }: ExplainAttribute): Message {
  if (type === null) return message("explain.attribute-untyped", { name });
  const own = rules(type, params);
  const kind = known(kinds, type, message("explain.kind.other", {}));
  if ("key" in own) return message("explain.attribute-broken", { name, type, kind, problem: own });
  const requiredness = message(own.required ? "explain.required" : "explain.optional", {});
  return own.values.length > 0
    ? message("explain.attribute-list", { name, type, kind, values: own.values, requiredness })
    : message("explain.attribute", { name, type, kind, requiredness });
}

function use({ slot, setting, name, params }: ExplainRequest["uses"][number]): Message {
  if (slot === "layout") {
    const grid = text(entry(params, "auto")) === "grid";
    return message("explain.layout", { name, auto: message(grid ? "explain.auto-grid" : "explain.auto-layers", {}) });
  }
  if (slot === "route") {
    return message("explain.route", { name, how: known(ways, name, message("explain.route.other", {})) });
  }
  if (slot === "view") return message("explain.view", { name });
  return message("explain.setting", { setting: setting ?? "", type: name });
}

export const explain: Explainer = {
  explain: (rol) => [
    message("explain.title", { name: rol.name }),
    ...(rol.attributes.length > 0 ? [message("explain.attributes", {}), ...rol.attributes.map(attribute)] : []),
    ...(rol.uses.length > 0 ? [message("explain.display", {}), ...rol.uses.map(use)] : []),
  ],
};
