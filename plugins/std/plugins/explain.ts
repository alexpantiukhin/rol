// Объяснение описания словами: правила берутся из params.
import type { ExplainAttribute, ExplainRequest, Explainer } from "@rol/plugin-api";
import { entry, text } from "./params.ts";
import { rules } from "./values.ts";

const values: Record<string, string> = {
  string: "любой текст",
  integer: "целое число",
  number: "число",
  boolean: "true или false",
  date: "дата вида ГГГГ-ММ-ДД",
  choice: "одно значение из списка",
};

function attribute({ name, type, params }: ExplainAttribute): string {
  if (type === null) return `- ${name}: любое значение, необязательный`;
  const own = rules(type, params);
  const kind = `${type} (${values[type] ?? "тип другого плагина"})`;
  if (typeof own === "string") return `- ${name}: ${kind}; ${own}, поэтому замечание получит любое значение`;
  const list = own.values.length > 0 ? `: ${own.values.join(", ")}` : "";
  return `- ${name}: ${kind}${list}; ${own.required ? "обязательный" : "необязательный"}`;
}

function use({ slot, setting, name, params }: ExplainRequest["uses"][number]): string {
  if (slot === "layout") {
    const auto = text(entry(params, "auto")) === "grid"
      ? "сеткой (grid)"
      : "слоями по связям (layers), а без связей — сеткой";
    return `- Раскладка ${name}: заданные места не двигаются, остальные дети расставляются ${auto}`;
  }
  if (slot === "route") {
    const how: Record<string, string> = {
      straight: "прямой ломаной",
      orthogonal: "под прямыми углами",
      avoid: "под прямыми углами в обход чужих элементов",
    };
    return `- Маршрут ${name}: линия идёт ${how[name] ?? "по правилам своего плагина"}`;
  }
  if (slot === "view") return `- Вид ${name}: карточка с именем экземпляра и именем описания`;
  return `- Настройка вида ${setting}: тип ${name}`;
}

export const explain: Explainer = {
  explain: (rol) =>
    [
      `## ${rol.name}`,
      ...(rol.attributes.length > 0 ? ["", "Значения атрибутов:", "", ...rol.attributes.map(attribute)] : []),
      ...(rol.uses.length > 0 ? ["", "Показ:", "", ...rol.uses.map(use)] : []),
      "",
    ].join("\n"),
};
