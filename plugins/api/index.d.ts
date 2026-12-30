/**
 * ROL plugin API, version 1. Execution rules are in plugin-api.md.
 * Types of the @rol/plugin-api package (MIT).
 */

/** A YAML value without interpretation: 1.10 arrives as the text "1.10". */
export type Value =
  | { kind: "scalar"; text: string; quoted: boolean }
  | { kind: "list"; items: Value[] }
  | { kind: "map"; entries: [key: string, value: Value][] };

/** params from the plugin reference in a description. */
export type Params = Value | null;

/** A user-facing message: a key of the plugin's catalog and the values for its template. */
export interface Message { key: string; params: Record<string, Param> }
export type Param = string | Message | Param[];

/** A finding on the batch element with number index. */
export interface Problem { index: number; message: Message }

/** Value type of an attribute or a view setting. */
export interface ValueType {
  /**
   * Returns only the values that do not fit. value is null when the attribute is declared
   * in a description and there is no value (project-format.md, "No value"): the type decides by params whether it is required.
   * A view setting is never null: without an entry in the variant it is not checked.
   * Unfilled values were not in the batch before: an incompatible change before ROL 1.0, plugin-api.md, "Versioning".
   */
  check(batch: { value: Value | null; params: Params }[]): Problem[];
}

export interface Size { width: number; height: number }
export interface Point { x: number; y: number }
export interface Box extends Point, Size {}

/** A child before its content is measured. */
export interface ChildWidthRequest {
  /** size from the Layer file, as written. */
  size: Value | null;
  /** Default size from the child's description. */
  defaultSize: Size | null;
  /** params of the parent's layout. */
  params: Params;
}

export interface LayoutChild {
  /** Variant key, unique on the Layer. */
  key: string;
  /**
   * How much room the content needs: for a container with children this is LayoutResult.content,
   * for the others, the largest on each side of View.measure and the room for the plain view.
   * The width is at least the one named in childWidths, and with null at least the width from the measure answer.
   * Neither side may be made smaller than content, so that nothing is cut off.
   */
  content: Size;
  /** Default size from the description; applies when the author has not set their own. */
  defaultSize: Size | null;
  /** place and size from the Layer file, as written. */
  place: Value | null;
  size: Value | null;
}

export interface LayoutRequest {
  params: Params;
  /** Room at the top for the parent's own content, computed as content without children: put children below it. Zeros for a Layer. */
  header: Size;
  /** Children in the standard order. */
  children: LayoutChild[];
  /** Links between children in the order of ends; a link of a nested element is raised to the child. */
  links: [from: string, to: string][];
}

export interface LayoutResult {
  /** One per child, in the same order; coordinates from the parent's origin. */
  boxes: Box[];
  /** Where inside the parent its origin is. */
  origin: Point;
  /** How much room the parent needs, including header and margins. */
  content: Size;
}

export interface Layout {
  /**
   * How wide the child will be if the content has enough room; null lets the view choose.
   * Called before View.measure. The lower bound for arrange is LayoutChild.content:
   * the named width, or the one chosen by the view, is already taken into account there.
   */
  childWidths(batch: ChildWidthRequest[]): (number | null)[];
  /** Findings on place and size that the layout does not understand: they become warnings. */
  checkPlaces(batch: { place: Value | null; size: Value | null; params: Params }[]): Problem[];
  arrange(batch: LayoutRequest[]): LayoutResult[];
}

export interface RouteLine {
  key: string;
  from: string;
  to: string;
  /** Bend points in Layer coordinates; empty means the author set none. */
  bends: Point[];
  params: Params;
}

export interface RouteRequest {
  /** All elements of the Layer in Layer coordinates; parent is the parent's key. */
  boxes: { key: string; parent: string | null; box: Box }[];
  lines: RouteLine[];
}

export interface Route {
  /** A polyline for each line, in the same order, at least two points. */
  route(request: RouteRequest): Point[][];
}

export interface ViewContent {
  name: string;
  typeName: string;
  /** Whether there are other Objects inside: room has to be left for them. */
  container: boolean;
  /** Values by group: library@version, project, own. */
  attributes: Record<string, Record<string, Value>>;
  settings: Record<string, Value>;
  params: Params;
  /** Width from the parent's layout to measure at; null lets the view choose and return it in the answer. */
  width: number | null;
}

export interface ViewItem extends ViewContent {
  /** Final size, at least LayoutChild.content on both sides. */
  size: Size;
}

export interface View {
  /** Styles of the view; they act only inside its elements. */
  css: string;
  /**
   * How much room the content needs at the width width; for a container, without children.
   * The answer is wider than width only if the content does not fit anything narrower. At a width larger
   * than in the answer the content must fit into the same height.
   * There is no browser, so text width is taken as an upper estimate: plugin-api.md, "Text width".
   */
  measure(batch: ViewContent[]): Size[];
  /** HTML of each element. Only what is allowed remains: plugin-api.md, "View HTML and CSS". */
  render(batch: ViewItem[]): string[];
}

/**
 * What the line look depends on. A call has one entry for all Relations of a Layer with this view and such input;
 * the name, id and place of an instance are not here: the look does not depend on them.
 */
export interface LineContent {
  /** Name of the description. */
  typeName: string;
  /** Values by group: library@version, project, own; groups and attributes are in alphabetical order. */
  attributes: Record<string, Record<string, Value>>;
  params: Params;
}

export interface LineLook {
  /** Color "#rrggbb". */
  color: string;
  /** Thickness in Layer coordinate units, from 0.5 to 20. */
  width: number;
  /** Dashes: dash, gap, dash…; 0, 2, 4, 6 or 8 lengths from 0.5 to 100; [] is a solid line. */
  dash: number[];
}

/** Look of a Relation line. The program draws the line, the plugin only names how it looks. */
export interface LineView {
  /** One call per Layer for this view. One answer per entry, in the same order; entries do not repeat. */
  look(batch: LineContent[]): LineLook[];
}

/** A description in the project model. */
export interface ModelDescription {
  kind: "object" | "relation" | "layer";
  /** As in the type of an instance: id or library@version/id. */
  ref: string;
  name: string;
  /** Own for this plugin: plugin-api.md, "What is own". */
  own: boolean;
  /** Own attributes only, together with inherited ones; empty for a foreign description. */
  attributes: ModelAttribute[];
}

export interface ModelAttribute {
  /** The group under which the value lies in an instance: library@version or project. */
  group: string;
  name: string;
  /** Name of the type in this plugin; null means there is no type or it is from another plugin, and the attribute was declared by the plugin's library. */
  type: string | null;
  /** Parameters of the own type; if type is null, this is null too. */
  params: Params;
}

/** An instance in the project model. */
export interface ModelInstance {
  /** Number in Model.descriptions; the kind and own are there. */
  description: number;
  id: string;
  name: string;
  /** Written values of own attributes by group; empty for a foreign instance. */
  attributes: Record<string, Record<string, Value>>;
  /** For a Relation, the numbers of both ends in Model.instances, in file order; null for the others. */
  ends: [first: number, second: number] | null;
}

/** A variant of an Object instance on a Layer. Which variants are included: plugin-api.md, "What is in the model". */
export interface ModelVariant {
  /** Numbers in Model.instances. */
  instance: number;
  layer: number;
  /** Variant number as in the file; 1 if not written. */
  variant: number;
  /** Number of the parent variant in Model.variants; null means directly on the Layer. */
  parent: number | null;
  /** Written values of own view settings; empty for a foreign variant: plugin-api.md, "What is own". */
  settings: Record<string, Value>;
}

/** The project model as the plugin sees it. This is a copy: the project cannot be changed through it. */
export interface Model {
  descriptions: ModelDescription[];
  instances: ModelInstance[];
  variants: ModelVariant[];
}

/** A violation of a plugin rule. What it can be put on: plugin-api.md, "Finding addressee". */
export interface ModelProblem {
  /** A description or an instance; of any kind: Object, Relation, Layer. */
  at: "description" | "instance";
  /** Number in Model.descriptions or Model.instances. */
  index: number;
  /**
   * Error or warning: the plugin decides. The field is required, without it the answer is invalid.
   * The field did not exist before: an incompatible change before ROL 1.0, plugin-api.md, "Versioning".
   */
  level: "error" | "warning";
  /** What is violated and why. */
  message: Message;
}

/** Rules over the project model. Called only if the project connected the plugin itself or it is its own plugin. */
export interface ProjectRules {
  /** One call per project check. */
  check(model: Model): ModelProblem[];
}

/** An attribute of the description asked about: only the plugin's own. */
export interface ExplainAttribute extends ModelAttribute {
  /** Text from the description as written; null if there is none. */
  description: string | null;
}

/** The description (rol) asked about. There are no instances or values here. */
export interface ExplainRequest {
  kind: "object" | "relation" | "layer";
  /** As in the type of an instance: id or library@version/id. */
  ref: string;
  name: string;
  description: string | null;
  /** Own attributes together with inherited ones: plugin-api.md, "What is own". */
  attributes: ExplainAttribute[];
  /** What the description takes from this plugin, defaults included; setting is the name of a view setting, null for the others. */
  uses: { slot: "view" | "layout" | "route" | "setting"; setting: string | null; name: string; params: Params }[];
}

/** The answer about how the plugin checks and shows a description. What it means for the business, the rol itself says. Called only on request of a person or an agent. */
export interface Explainer {
  /** Blocks of Markdown, one message each; the JSON of the answer is at most 64 KB. */
  explain(rol: ExplainRequest): Message[];
}

/** Default export of the entry module of a plugin. Names are unique across the whole plugin. */
export interface Plugin {
  api: 1;
  valueTypes?: Record<string, ValueType>;
  layouts?: Record<string, Layout>;
  routes?: Record<string, Route>;
  views?: Record<string, View>;
  lineViews?: Record<string, LineView>;
  project?: ProjectRules;
  explain?: Explainer;
}
