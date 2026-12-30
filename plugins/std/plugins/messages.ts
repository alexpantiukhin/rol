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
} as const;

export function message<K extends keyof typeof declared>(
  key: K,
  params: Record<(typeof declared)[K][number], Param>,
): Message {
  return { key, params };
}
