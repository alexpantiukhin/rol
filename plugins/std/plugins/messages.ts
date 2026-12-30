// Keys of the messages of std with the names of their parameters; the English templates are in messages/en.json.
import type { Message, Param } from "@rol/plugin-api";

export const declared = {
  "params.unknown": ["type", "expected"],
  "params.required-not-boolean": [],
  "params.choice-values": [],
  "value.required": [],
  "value.not-scalar": ["type"],
  "value.not-integer": ["value"],
  "value.not-number": ["value"],
  "value.not-boolean": ["value"],
  "value.not-date": ["value"],
  "value.not-in-list": ["value", "values"],
  "place.invalid": [],
  "size.invalid": [],
  "explain.title": ["name"],
  "explain.attributes": [],
  "explain.display": [],
  "explain.attribute-untyped": ["name"],
  "explain.attribute": ["name", "type", "kind", "requiredness"],
  "explain.attribute-list": ["name", "type", "kind", "values", "requiredness"],
  "explain.attribute-broken": ["name", "type", "kind", "problem"],
  "explain.kind.string": [],
  "explain.kind.integer": [],
  "explain.kind.number": [],
  "explain.kind.boolean": [],
  "explain.kind.date": [],
  "explain.kind.choice": [],
  "explain.kind.other": [],
  "explain.required": [],
  "explain.optional": [],
  "explain.layout": ["name", "auto"],
  "explain.auto-grid": [],
  "explain.auto-layers": [],
  "explain.route": ["name", "how"],
  "explain.route.straight": [],
  "explain.route.orthogonal": [],
  "explain.route.avoid": [],
  "explain.route.other": [],
  "explain.view": ["name"],
  "explain.setting": ["setting", "type"],
} as const;

export function message<K extends keyof typeof declared>(
  key: K,
  params: Record<(typeof declared)[K][number], Param>,
): Message {
  return { key, params };
}
