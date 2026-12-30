// Базовые типы значений.
import type { Params, Problem, Value, ValueType } from "@rol/plugin-api";
import { entry, numberText, onlyKeys, text } from "./params.ts";

export interface Rules {
  required: boolean;
  /** Допустимые значения choice; у остальных типов пусто. */
  values: string[];
}

/** Правила из params; строка — чем params не годятся. */
export function rules(type: string, params: Params): Rules | string {
  const keys = type === "choice" ? ["required", "values"] : ["required"];
  if (!onlyKeys(params, keys)) return `непонятные params типа ${type}: ожидаются только ${keys.join(", ")}`;
  const written = entry(params, "required");
  const required = text(written);
  if (written !== null && required !== "true" && required !== "false") return "required принимает true или false";
  if (type !== "choice") return { required: required === "true", values: [] };
  const list = entry(params, "values");
  const values = list?.kind === "list" ? list.items.map(text) : [];
  if (values.length === 0 || values.includes(null)) return "choice требует params.values: непустой список значений";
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

/** Почему значение не подходит; null — подходит. */
type Judge = (written: string, rules: Rules) => string | null;

function valueType(type: string, judge: Judge): ValueType {
  const wrong = (value: Value | null, params: Params): string | null => {
    const own = rules(type, params);
    if (typeof own === "string") return own;
    if (value === null || (value.kind === "scalar" && value.text === "")) {
      return own.required ? "обязательное значение не заполнено" : null;
    }
    if (value.kind !== "scalar") return `тип ${type} принимает одно значение, а не список или отображение`;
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
  integer: valueType("integer", (v) => (/^[+-]?\d+$/.test(v) ? null : `«${v}» — не целое число`)),
  number: valueType("number", (v) => (numberText.test(v) ? null : `«${v}» — не число`)),
  boolean: valueType("boolean", (v) => (v === "true" || v === "false" ? null : `«${v}» — не true и не false`)),
  date: valueType("date", (v) => (date(v) ? null : `«${v}» — не дата вида ГГГГ-ММ-ДД`)),
  choice: valueType("choice", (v, own) => (own.values.includes(v) ? null : `«${v}» — не из списка: ${own.values.join(", ")}`)),
};
