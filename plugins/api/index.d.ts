/**
 * API плагинов ROL, версия 1. Правила исполнения — plugin-api.md.
 * Типы пакета @rol/plugin-api (MIT).
 */

/** Значение YAML без толкования: 1.10 приходит текстом "1.10". */
export type Value =
  | { kind: "scalar"; text: string; quoted: boolean }
  | { kind: "list"; items: Value[] }
  | { kind: "map"; entries: [key: string, value: Value][] };

/** params из ссылки на плагин в описании. */
export type Params = Value | null;

/** Замечание к элементу пакета с номером index. */
export interface Problem { index: number; message: string }

/** Тип значения атрибута или настройки вида. */
export interface ValueType {
  /**
   * Возвращает только неподходящие значения. value — null, когда атрибут объявлен
   * в описании, а значения нет (project-format.md, «Значения нет»): обязателен ли он, решает тип по params.
   * У настройки вида null не бывает: без записи в варианте она не проверяется.
   * Раньше незаполненных в пакете не было: несовместимое изменение до ROL 1.0, plugin-api.md, «Версионирование».
   */
  check(batch: { value: Value | null; params: Params }[]): Problem[];
}

export interface Size { width: number; height: number }
export interface Point { x: number; y: number }
export interface Box extends Point, Size {}

/** Ребёнок до измерения содержимого. */
export interface ChildWidthRequest {
  /** size из файла Layer, как записан. */
  size: Value | null;
  /** Размер по умолчанию из описания ребёнка. */
  defaultSize: Size | null;
  /** params раскладки родителя. */
  params: Params;
}

export interface LayoutChild {
  /** Ключ варианта, уникален на Layer. */
  key: string;
  /**
   * Сколько места нужно содержимому: у контейнера с детьми это LayoutResult.content,
   * у остальных — наибольшее по каждой стороне из View.measure и места под простой вид.
   * Ширина не меньше названной в childWidths, а при null — не меньше ширины из ответа measure.
   * Меньше content делать нельзя ни по одной стороне, чтобы не обрезать.
   */
  content: Size;
  /** Размер по умолчанию из описания; действует, когда автор не задал свой. */
  defaultSize: Size | null;
  /** place и size из файла Layer, как записаны. */
  place: Value | null;
  size: Value | null;
}

export interface LayoutRequest {
  params: Params;
  /** Место сверху под содержимое самого родителя, считается как content без детей: детей ставить ниже. Для Layer — нули. */
  header: Size;
  /** Дети в стандартном порядке. */
  children: LayoutChild[];
  /** Связи между детьми в порядке ends; связь вложенного поднята до ребёнка. */
  links: [from: string, to: string][];
}

export interface LayoutResult {
  /** По одному на ребёнка, в том же порядке; координаты от начала координат родителя. */
  boxes: Box[];
  /** Где внутри родителя его начало координат. */
  origin: Point;
  /** Сколько места нужно родителю вместе с header и полями. */
  content: Size;
}

export interface Layout {
  /**
   * Какой ширины будет ребёнок, если содержимому хватит; null — выбирает вид.
   * Вызывается до View.measure. Нижняя граница для arrange — LayoutChild.content:
   * названная ширина или выбранная видом в нём уже учтена.
   */
  childWidths(batch: ChildWidthRequest[]): (number | null)[];
  /** Замечания к place и size, которые раскладка не понимает: станут предупреждениями. */
  checkPlaces(batch: { place: Value | null; size: Value | null; params: Params }[]): Problem[];
  arrange(batch: LayoutRequest[]): LayoutResult[];
}

export interface RouteLine {
  key: string;
  from: string;
  to: string;
  /** Точки изгиба в координатах Layer; пусто — автор их не задал. */
  bends: Point[];
  params: Params;
}

export interface RouteRequest {
  /** Все элементы Layer в координатах Layer; parent — ключ родителя. */
  boxes: { key: string; parent: string | null; box: Box }[];
  lines: RouteLine[];
}

export interface Route {
  /** Ломаная для каждой линии, в том же порядке, не меньше двух точек. */
  route(request: RouteRequest): Point[][];
}

export interface ViewContent {
  name: string;
  typeName: string;
  /** Есть ли внутри другие Object: им нужно оставить место. */
  container: boolean;
  /** Значения по группам: библиотека@версия, project, own. */
  attributes: Record<string, Record<string, Value>>;
  settings: Record<string, Value>;
  params: Params;
  /** Ширина от раскладки родителя, при которой измерять; null — вид выбирает сам и возвращает в ответе. */
  width: number | null;
}

export interface ViewItem extends ViewContent {
  /** Итоговый размер, не меньше LayoutChild.content по обеим сторонам. */
  size: Size;
}

export interface View {
  /** Стили вида; действуют только внутри его элементов. */
  css: string;
  /**
   * Сколько места нужно содержимому при ширине width; у контейнера — без детей.
   * Ответ шире width — только если уже содержимое не помещается. При большей ширине,
   * чем в ответе, содержимое обязано помещаться в ту же высоту.
   * Браузера нет, поэтому ширина текста берётся верхней оценкой: plugin-api.md, «Ширина текста».
   */
  measure(batch: ViewContent[]): Size[];
  /** HTML каждого элемента. Остаётся только разрешённое: plugin-api.md, «HTML и CSS вида». */
  render(batch: ViewItem[]): string[];
}

/**
 * От чего зависит вид линии. В вызове одна запись на все Relation Layer с этим видом и таким входом;
 * имени, id и места экземпляра здесь нет: вид от них не зависит.
 */
export interface LineContent {
  /** Имя описания. */
  typeName: string;
  /** Значения по группам: библиотека@версия, project, own; группы и атрибуты — по алфавиту. */
  attributes: Record<string, Record<string, Value>>;
  params: Params;
}

export interface LineLook {
  /** Цвет "#rrggbb". */
  color: string;
  /** Толщина в единицах координат Layer, от 0.5 до 20. */
  width: number;
  /** Пунктир: штрих, пробел, штрих…; 0, 2, 4, 6 или 8 длин от 0.5 до 100; [] — сплошная. */
  dash: number[];
}

/** Вид линии Relation. Рисует линию программа, плагин только называет, как она выглядит. */
export interface LineView {
  /** Один вызов на Layer для этого вида. По одному ответу на запись, в том же порядке; записи не повторяются. */
  look(batch: LineContent[]): LineLook[];
}

/** Описание в модели проекта. */
export interface ModelDescription {
  kind: "object" | "relation" | "layer";
  /** Как в type экземпляра: id или библиотека@версия/id. */
  ref: string;
  name: string;
  /** Своё для этого плагина: plugin-api.md, «Что своё». */
  own: boolean;
  /** Только свои атрибуты, вместе с унаследованными; у чужого описания пусто. */
  attributes: ModelAttribute[];
}

export interface ModelAttribute {
  /** Группа, под которой значение лежит в экземпляре: библиотека@версия или project. */
  group: string;
  name: string;
  /** Имя типа в этом плагине; null — типа нет или он из другого плагина, а объявила атрибут библиотека плагина. */
  type: string | null;
  /** Параметры своего типа; type — null, значит и здесь null. */
  params: Params;
}

/** Экземпляр в модели проекта. */
export interface ModelInstance {
  /** Номер в Model.descriptions; вид и own — там. */
  description: number;
  id: string;
  name: string;
  /** Записанные значения своих атрибутов по группам; у чужого экземпляра пусто. */
  attributes: Record<string, Record<string, Value>>;
  /** У Relation — номера обоих концов в Model.instances, в порядке файла; у остальных — null. */
  ends: [first: number, second: number] | null;
}

/** Вариант экземпляра Object на Layer. Какие варианты входят — plugin-api.md, «Что в модели». */
export interface ModelVariant {
  /** Номера в Model.instances. */
  instance: number;
  layer: number;
  /** Номер варианта, как в файле; без записи — 1. */
  variant: number;
  /** Номер варианта-родителя в Model.variants; null — прямо на Layer. */
  parent: number | null;
  /** Записанные значения своих настроек вида; у чужого варианта пусто: plugin-api.md, «Что своё». */
  settings: Record<string, Value>;
}

/** Модель проекта глазами плагина. Это копия: изменить через неё проект нельзя. */
export interface Model {
  descriptions: ModelDescription[];
  instances: ModelInstance[];
  variants: ModelVariant[];
}

/** Нарушение правила плагина. Кому его можно поставить — plugin-api.md, «Адресат замечания». */
export interface ModelProblem {
  /** Описание или экземпляр; вид любой: Object, Relation, Layer. */
  at: "description" | "instance";
  /** Номер в Model.descriptions или Model.instances. */
  index: number;
  /**
   * Ошибка или предупреждение: решает плагин. Поле обязательно, без него ответ негодный.
   * Раньше поля не было: несовместимое изменение до ROL 1.0, plugin-api.md, «Версионирование».
   */
  level: "error" | "warning";
  /** Что нарушено и почему. */
  message: string;
}

/** Правила по модели проекта. Вызываются, только если проект подключил плагин сам или это его собственный плагин. */
export interface ProjectRules {
  /** Один вызов на проверку проекта. */
  check(model: Model): ModelProblem[];
}

/** Атрибут описания, о котором спрашивают: только свой для этого плагина. */
export interface ExplainAttribute extends ModelAttribute {
  /** Текст из описания, как записан; null — его нет. */
  description: string | null;
}

/** Описание (rol), о котором спрашивают. Экземпляров и значений здесь нет. */
export interface ExplainRequest {
  kind: "object" | "relation" | "layer";
  /** Как в type экземпляра: id или библиотека@версия/id. */
  ref: string;
  name: string;
  description: string | null;
  /** Свои атрибуты вместе с унаследованными: plugin-api.md, «Что своё». */
  attributes: ExplainAttribute[];
  /** Что описание берёт из этого плагина, в том числе по умолчанию; setting — имя настройки вида, у остальных null. */
  uses: { slot: "view" | "layout" | "route" | "setting"; setting: string | null; name: string; params: Params }[];
}

/** Ответ о том, как плагин проверяет и показывает описание. Что оно значит для дела, говорит сам rol. Вызывается только по запросу человека или агента. */
export interface Explainer {
  /** Markdown, не больше 64 КБ. */
  explain(rol: ExplainRequest): string;
}

/** Экспорт по умолчанию входного модуля плагина. Имена уникальны во всём плагине. */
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
