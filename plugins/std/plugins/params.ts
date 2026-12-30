// Общее для разделов std: разбор значений YAML и точность чисел.
import type { Params, Value } from "@rol/plugin-api";

export const entry = (value: Value | null, key: string): Value | null =>
  value?.kind === "map" ? (value.entries.find(([name]) => name === key)?.[1] ?? null) : null;

export const text = (value: Value | null): string | null => (value?.kind === "scalar" ? value.text : null);

export const numberText = /^[+-]?\d+(\.\d+)?([eE][+-]?\d+)?$/;

export const number = (value: Value | null): number | null => {
  const written = text(value);
  if (written === null || !numberText.test(written)) return null;
  const parsed = Number(written);
  return Number.isFinite(parsed) ? parsed : null;
};

/** Записаны только названные ключи. */
export const onlyKeys = (params: Params, keys: string[]): boolean =>
  params === null || (params.kind === "map" && params.entries.every(([key]) => keys.includes(key)));

/** Дальше этого умножение на 100 теряет точность, а шаг 0,01 — смысл. */
const coarse = (value: number): boolean => Math.abs(value * 100) > Number.MAX_SAFE_INTEGER;

/** Сумма, вышедшая за конечные числа, остаётся крайним конечным: ответ обязан быть числом. */
const finite = (value: number): number => Math.max(-Number.MAX_VALUE, Math.min(value, Number.MAX_VALUE));

/**
 * Координаты std — с шагом 0,01; прибавление нуля убирает -0. Целое и число, у которого сотые уже не различить,
 * остаются как есть.
 */
export const round = (value: number): number =>
  Number.isInteger(value) || coarse(value) ? finite(value) + 0 : Math.round(value * 100) / 100 + 0;

/** То же для размера: вверх, результат никогда не меньше числа, чтобы не урезать содержимое. */
export const roundUp = (value: number): number => {
  if (coarse(value)) return finite(Math.ceil(value));
  const near = round(value);
  if (near >= value) return near;
  const up = Math.ceil(value * 100) / 100;
  if (up >= value) return up;
  // Произведение на 100 само округлилось вниз; где шаг крупнее 0,01, число остаётся как есть.
  const next = (Math.ceil(value * 100) + 1) / 100;
  return next >= value ? next : value;
};
