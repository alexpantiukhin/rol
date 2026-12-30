// Builders of inputs of std functions. A test sets only what matters to it.
import type {
  Box, LayoutChild, LayoutRequest, Params, RouteLine, RouteRequest, Value, ViewContent, ViewItem,
} from "@rol/plugin-api";

export const scalar = (text: string, quoted = false): Value => ({ kind: "scalar", text, quoted });
export const list = (...items: Value[]): Value => ({ kind: "list", items });
export const map = (entries: Record<string, Value>): Value => ({ kind: "map", entries: Object.entries(entries) });
export const size = (width: number, height: number): Value =>
  map({ width: scalar(String(width)), height: scalar(String(height)) });
export const place = (x: number, y: number): Value => map({ x: scalar(String(x)), y: scalar(String(y)) });

export const child = (key: string, over: Partial<LayoutChild> = {}): LayoutChild => ({
  key, content: { width: 0, height: 0 }, defaultSize: null, place: null, size: null, ...over,
});

export const layoutRequest = (
  children: LayoutChild[], links: [string, string][] = [], params: Params = null,
): LayoutRequest => ({ params, header: { width: 0, height: 0 }, children, links });

export const box = (x: number, y: number, width = 100, height = 60): Box => ({ x, y, width, height });

export const line = (key: string, from: string, to: string, over: Partial<RouteLine> = {}): RouteLine => ({
  key, from, to, bends: [], params: null, ...over,
});

export const routeRequest = (
  boxes: Record<string, Box>, lines: RouteLine[], parents: Record<string, string> = {},
): RouteRequest => ({
  boxes: Object.entries(boxes).map(([key, b]) => ({ key, parent: parents[key] ?? null, box: b })),
  lines,
});

export const viewContent = (name: string, over: Partial<ViewContent> = {}): ViewContent => ({
  name, typeName: "Service", container: false, attributes: {}, settings: {}, params: null, width: null, ...over,
});

export const viewItem = (content: ViewContent, width: number, height: number): ViewItem => ({
  ...content, size: { width, height },
});
