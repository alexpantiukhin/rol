// Preinstalled ROL plugin.
import type { Plugin } from "@rol/plugin-api";
import { avoidRoute } from "./avoid.ts";
import { card } from "./card.ts";
import { explain } from "./explain.ts";
import { free } from "./free.ts";
import { orthogonal, straight } from "./lines.ts";
import { valueTypes } from "./values.ts";

/** Limit of detour search steps per line: in steps, not in time, so that the result does not depend on the machine. */
const AVOID_STEPS = 20_000;

const std: Plugin = {
  api: 1,
  valueTypes,
  layouts: { free },
  routes: { straight, orthogonal, avoid: avoidRoute(AVOID_STEPS) },
  views: { card },
  explain,
};

export default std;
