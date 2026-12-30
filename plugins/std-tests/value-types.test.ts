import { describe, expect, it } from "vitest";
import type { Params, Value } from "@rol/plugin-api";
import std from "../std/plugins/std.ts";
import { list, map, scalar } from "./support/inputs.ts";

/** Номера записей пакета, на которые тип дал замечание. */
function rejected(type: string, values: (Value | null)[], params: Params = null): number[] {
  const problems = std.valueTypes![type]!.check(values.map((value) => ({ value, params })));
  for (const problem of problems) expect(problem.message).not.toBe("");
  return problems.map((problem) => problem.index).sort((a, b) => a - b);
}

const choice = map({ values: list(scalar("dev"), scalar("prod")) });

const cases: { type: string; params: Params; good: Value[]; bad: Value[] }[] = [
  {
    type: "string", params: null,
    good: [scalar("имя"), scalar("1234567890"), scalar("true", true)],
    bad: [list(scalar("a")), map({ a: scalar("1") })],
  },
  {
    type: "integer", params: null,
    good: [scalar("0"), scalar("42"), scalar("-7")],
    bad: [scalar("1.5"), scalar("abc"), scalar("12a"), list(scalar("1"))],
  },
  {
    type: "number", params: null,
    good: [scalar("0"), scalar("-3.5"), scalar("1.10")],
    bad: [scalar("abc"), scalar("1,5"), list(scalar("1"))],
  },
  {
    type: "boolean", params: null,
    good: [scalar("true"), scalar("false")],
    bad: [scalar("да"), scalar("2"), list(scalar("true"))],
  },
  {
    type: "date", params: null,
    good: [scalar("2026-02-28"), scalar("2028-02-29")],
    bad: [scalar("2026-02-30"), scalar("2026-13-01"), scalar("28.02.2026"), scalar("2026-2-8")],
  },
  {
    type: "choice", params: choice,
    good: [scalar("dev"), scalar("prod")],
    bad: [scalar("test"), scalar("DEV"), list(scalar("dev"))],
  },
];

describe("типы значений std", () => {
  it("value types: значение не того вида даёт замечание", () => {
    for (const { type, params, good, bad } of cases) {
      expect(rejected(type, good, params), `годные ${type}`).toEqual([]);
      expect(rejected(type, bad, params), `негодные ${type}`).toEqual(bad.map((_, index) => index));
      expect(rejected(type, [good[0]!, bad[0]!, good[0]!], params), `номер в пакете ${type}`).toEqual([1]);
    }
  });

  it("value types: required и незнакомый params", () => {
    for (const { type, params, good } of cases) {
      const own: Record<string, Value> = params?.kind === "map" ? Object.fromEntries(params.entries) : {};
      const empty = [null, scalar("", true)];
      const required = map({ ...own, required: scalar("true") });
      expect(rejected(type, empty, required), `required ${type}`).toEqual([0, 1]);
      expect(rejected(type, [good[0]!], required), `заполненное ${type}`).toEqual([]);
      expect(rejected(type, empty, params), `без required ${type}`).toEqual([]);

      for (const wrong of [
        map({ ...own, requred: scalar("true") }),
        map({ ...own, required: scalar("иногда") }),
      ]) {
        expect(rejected(type, [good[0]!, null], wrong), `негодный params ${type}`).toEqual([0, 1]);
      }
    }
    expect(rejected("choice", [scalar("dev"), null], map({ values: scalar("dev") }))).toEqual([0, 1]);
  });
});
