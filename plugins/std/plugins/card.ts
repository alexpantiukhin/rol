// Вид-карточка: имя экземпляра и имя описания.
import type { View, ViewContent } from "@rol/plugin-api";

const WIDTH = 160;
/** Знак не шире 20 при шрифте 14 и строке 20: plugin-api.md, «Ширина текста». */
const CHAR = 20;
const LINE = 20;
/** Поле и рамка с двух сторон. */
const FRAME = 2 * (8 + 1);

const css =
  ".card{box-sizing:border-box;width:100%;height:100%;padding:8px;border:1px solid #888;border-radius:6px;" +
  "font:14px/20px system-ui,sans-serif;white-space:pre-wrap;line-break:anywhere;tab-size:1}" +
  ".type{opacity:0.7}";

const widthOf = (content: ViewContent): number => Math.max(content.width ?? WIDTH, CHAR + FRAME);

function lines(text: string, width: number): number {
  const fit = Math.floor((width - FRAME) / CHAR);
  // Переносы — те же, что считает ядро, и возврат каретки.
  return text.split(/\r\n|[\n\r\v\f\x85\u{2028}\u{2029}]/u).reduce((sum, line) => sum + Math.max(1, Math.ceil([...line].length / fit)), 0);
}

const escapes: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escape = (text: string): string => text.replace(/[&<>"']/g, (char) => escapes[char]!);

export const card: View = {
  css,
  measure: (batch) =>
    batch.map((content) => {
      const width = widthOf(content);
      const height = (lines(content.name, width) + lines(content.typeName, width)) * LINE + FRAME;
      return { width, height };
    }),
  // Без пробелов между тегами: при pre-wrap они были бы видны.
  render: (batch) =>
    batch.map((item) =>
      `<div class="card"><div class="name">${escape(item.name)}</div><div class="type">${escape(item.typeName)}</div></div>`),
};
