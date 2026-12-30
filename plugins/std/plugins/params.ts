// Common to the sections of std: parsing of YAML values and number precision.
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

/** Only the named keys are written. */
export const onlyKeys = (params: Params, keys: string[]): boolean =>
  params === null || (params.kind === "map" && params.entries.every(([key]) => keys.includes(key)));

/** Beyond this, multiplication by 100 loses precision, and the 0.01 step loses its meaning. */
const coarse = (value: number): boolean => Math.abs(value * 100) > Number.MAX_SAFE_INTEGER;

/** A sum that went beyond finite numbers stays the extreme finite one: the answer must be a number. */
const finite = (value: number): number => Math.max(-Number.MAX_VALUE, Math.min(value, Number.MAX_VALUE));

/**
 * Coordinates of std have a step of 0.01; adding zero removes -0. A whole number and a number whose hundredths can no
 * longer be told apart stay as they are.
 */
export const round = (value: number): number =>
  Number.isInteger(value) || coarse(value) ? finite(value) + 0 : Math.round(value * 100) / 100 + 0;

/** The same for a size: upwards, the result is never less than the number, so that content is not cut. */
export const roundUp = (value: number): number => {
  if (coarse(value)) return finite(Math.ceil(value));
  const near = round(value);
  if (near >= value) return near;
  const up = Math.ceil(value * 100) / 100;
  if (up >= value) return up;
  // The product by 100 was itself rounded down; where the step is coarser than 0.01, the number stays as it is.
  const next = (Math.ceil(value * 100) + 1) / 100;
  return next >= value ? next : value;
};
