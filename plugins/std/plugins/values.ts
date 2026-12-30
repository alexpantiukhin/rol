// Basic value types.
import type { Message, Params, Problem, Value, ValueType } from "@rol/plugin-api";
import { message } from "./messages.ts";
import { entry, numberText, onlyKeys, text } from "./params.ts";

export interface Rules {
  required: boolean;
  /** Allowed values of choice; empty for the other types. */
  values: string[];
}

/** Rules from params; a message tells what is wrong with params. */
export function rules(type: string, params: Params): Rules | Message {
  const keys = type === "choice" ? ["required", "values"] : ["required"];
  if (!onlyKeys(params, keys)) return message("params.unknown", { type, expected: keys });
  const written = entry(params, "required");
  const required = text(written);
  if (written !== null && required !== "true" && required !== "false") return message("params.required-not-boolean", {});
  if (type !== "choice") return { required: required === "true", values: [] };
  const list = entry(params, "values");
  const values = list?.kind === "list" ? list.items.map(text) : [];
  if (values.length === 0 || values.includes(null)) return message("params.choice-values", {});
  return { required: required === "true", values: values as string[] };
}

function date(written: string): boolean {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(written);
  if (parts === null) return false;
  const [year, month, day] = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1]!;
}

/** Why the value does not fit; null means it fits. */
type Judge = (written: string, rules: Rules) => Message | null;

function valueType(type: string, judge: Judge): ValueType {
  const wrong = (value: Value | null, params: Params): Message | null => {
    const own = rules(type, params);
    if ("key" in own) return own;
    if (value === null || (value.kind === "scalar" && value.text === "")) {
      return own.required ? message("value.required", {}) : null;
    }
    if (value.kind !== "scalar") return message("value.not-scalar", { type });
    return judge(value.text, own);
  };
  return {
    check(batch) {
      const problems: Problem[] = [];
      batch.forEach(({ value, params }, index) => {
        const found = wrong(value, params);
        if (found !== null) problems.push({ index, message: found });
      });
      return problems;
    },
  };
}

export const valueTypes: Record<string, ValueType> = {
  string: valueType("string", () => null),
  integer: valueType("integer", (value) => (/^[+-]?\d+$/.test(value) ? null : message("value.not-integer", { value }))),
  number: valueType("number", (value) => (numberText.test(value) ? null : message("value.not-number", { value }))),
  boolean: valueType("boolean", (value) =>
    value === "true" || value === "false" ? null : message("value.not-boolean", { value })),
  date: valueType("date", (value) => (date(value) ? null : message("value.not-date", { value }))),
  choice: valueType("choice", (value, own) =>
    own.values.includes(value) ? null : message("value.not-in-list", { value, values: own.values })),
};
