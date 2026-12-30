// Basic value types.
import type { Params, Problem, Value, ValueType } from "@rol/plugin-api";
import { entry, numberText, onlyKeys, text } from "./params.ts";

export interface Rules {
  required: boolean;
  /** Allowed values of choice; empty for the other types. */
  values: string[];
}

/** Rules from params; a string tells what is wrong with params. */
export function rules(type: string, params: Params): Rules | string {
  const keys = type === "choice" ? ["required", "values"] : ["required"];
  if (!onlyKeys(params, keys)) return `unrecognized params of type ${type}: only ${keys.join(", ")} expected`;
  const written = entry(params, "required");
  const required = text(written);
  if (written !== null && required !== "true" && required !== "false") return "required takes true or false";
  if (type !== "choice") return { required: required === "true", values: [] };
  const list = entry(params, "values");
  const values = list?.kind === "list" ? list.items.map(text) : [];
  if (values.length === 0 || values.includes(null)) return "choice requires params.values: a non-empty list of values";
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
type Judge = (written: string, rules: Rules) => string | null;

function valueType(type: string, judge: Judge): ValueType {
  const wrong = (value: Value | null, params: Params): string | null => {
    const own = rules(type, params);
    if (typeof own === "string") return own;
    if (value === null || (value.kind === "scalar" && value.text === "")) {
      return own.required ? "a required value is not filled in" : null;
    }
    if (value.kind !== "scalar") return `type ${type} takes a single value, not a list or a map`;
    return judge(value.text, own);
  };
  return {
    check(batch) {
      const problems: Problem[] = [];
      batch.forEach(({ value, params }, index) => {
        const message = wrong(value, params);
        if (message !== null) problems.push({ index, message });
      });
      return problems;
    },
  };
}

export const valueTypes: Record<string, ValueType> = {
  string: valueType("string", () => null),
  integer: valueType("integer", (v) => (/^[+-]?\d+$/.test(v) ? null : `"${v}" is not a whole number`)),
  number: valueType("number", (v) => (numberText.test(v) ? null : `"${v}" is not a number`)),
  boolean: valueType("boolean", (v) => (v === "true" || v === "false" ? null : `"${v}" is neither true nor false`)),
  date: valueType("date", (v) => (date(v) ? null : `"${v}" is not a date as YYYY-MM-DD`)),
  choice: valueType("choice", (v, own) => (own.values.includes(v) ? null : `"${v}" is not in the list: ${own.values.join(", ")}`)),
};
