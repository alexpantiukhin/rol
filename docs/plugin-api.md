# Contract: plugin API

Version: `1` (the `api` field). Types are in [index.d.ts](../plugins/api/index.d.ts), execution rules are here.

## Participants

- Producer: a plugin, a TypeScript module that `plugin` in a library's `project.rol` points to. A program may execute only the library named `std`.
- Consumer: a program that reads a ROL project (below, "the program" or "the core"). Plugin documentation is read by a person and an agent.

## Messages

Neither the program's parser nor a plugin gives ready text to the user: a finding and a line of an explanation are a key with parameters, and whoever shows it renders it in the user's language.

```ts
interface Message { key: string; params: Record<string, Param> }
type Param = string | Message | Param[];
```

- A key matches `[a-z0-9]+([.-][a-z0-9]+)*`. The key `doc` is reserved for [documentation](#documentation).
- `params` is always present, `{}` when there are none.
- Keys belong to the plugin that returned them. The program passes on which plugin that is (`library@version` or the project), so plugins need no prefixes.
- A message without a valid `key` or `params` fails the call the same way a wrong answer type does.

**Catalogs.** A plugin keeps its templates in `plugins/messages/en.json`, other languages in `plugins/messages/<tag>.json` with a BCP 47 tag such as `ru` or `pt-BR`: UTF-8, one flat JSON object from key to template, up to 1 MB each. Like the README they are read without running the plugin. A missing catalog or entry is not an error: the key is shown.

**Rendering.** A placeholder is `{name}` without spaces; it is replaced by the parameter `name`: a string as is, a message rendered by the same rule, a list as its items joined by `, `. The replacement is one pass: the inserted text is not expanded again. A placeholder with no parameter stays as written, and so does any other brace.

The parser's messages use the same shape and rule: [project-format.md, "Parser messages"](project-format.md#parser-messages).

## Documentation

It is desirable to supply documentation with a plugin, the file `plugins/README.md` ([rule](project-format.md#project-folder)); if it is absent there is neither an error nor a warning. It is the English value of the key `doc`; translations are `plugins/README.<tag>.md`, and `README.md` stands in for a missing one. On request the program returns `{ key: "doc", params: {} }` without running the plugin, including for plugins this version of the program does not execute, and whoever shows it takes the text from the file of the user's language. `doc` does not appear in the JSON catalogs. If there is no documentation, the program says so on request. Good documentation says what each name in the plugin sections does, what `params` it has and which rules the plugin checks. The business meaning of attributes is described not here but in the rol: in their `description`.

## Format

The entry module exports a `Plugin` object by default. Only relative paths inside `plugins/` of the same library and only types from `@rol/plugin-api` may be imported. The syntax is erasable TypeScript: types are removed without producing code, so `enum`, a `namespace` with code and parameter properties in a constructor are not allowed.

Data is passed as copies, like JSON. Calls are synchronous and batched: one call serves many elements.

## Plugin sections

| Section | Who chooses it | What it does |
|---|---|---|
| `valueTypes` | `type` of an attribute or a view setting | Checks the value; decides whether it may be left unfilled |
| `layouts` | `layout` of an Object or Layer description | Places children |
| `routes` | `route` of a Relation description | Draws the paths of lines |
| `views` | `view` of an Object description | Draws an element: HTML and CSS |
| `lineViews` | `view` of a Relation description | Names the color, thickness and dashes of a line |
| `project` | The project that connected the plugin | Checks rules over the project model |
| `explain` | A person or an agent that asked about a description | Says how the plugin checks and shows the description |

## Required value

The core does not know whether an attribute is required. It passes to the type every typed attribute of every instance, filled or not: with [no value](project-format.md#no-value) `value` is `null`. The type decides by its `params` whether to require a value. A finding on `null` is the same `value-invalid` finding as for a wrong value, and it has one position however the absence is written: the start of the instance file. An attribute without a type has no plugin, so it cannot be required.

## Project model rules

`project.check` receives the project model and names violations. Each becomes a `rule-violated` finding; whether it is an error or a warning is said by `level` in the answer.

- **When it is called.** The plugin has a `project` section, and the library with this version of the plugin was connected by the checked project itself, or it is the project's own plugin. For a plugin that came only through other libraries the other sections work, but `project` does not.
- **What is own.** The model is built by this definition, and the addressee rule relies on it:
  - an attribute is own if its type is from this version of the plugin or it was declared by a description from the plugin's library (for an own plugin, from the project itself);
  - a description is own if it lies in the plugin's library (in the project itself) or its result, together with what is inherited, has an own attribute, typed or not. In the first case the type itself is own, so attributes are not required;
  - an instance and a variant are own if their description is;
  - a view setting of an own variant is own by the same rule as an attribute: an own type, or declared by a description from the plugin's library. It does not make a description own.
- **What is passed about an element.** For an own one, its own attributes and their written values, for a variant, the written values of its own settings. For a foreign one, attributes and settings are empty: the plugin does not know their meaning; id, name, description, ends and place among variants remain. An own element has no foreign attributes and settings either; for an own attribute with a foreign type, `type` and `params` are `null`; there is no `own` group either: the description does not declare its attributes.
- **Finding addressee.** The model shows more than can be named in an answer. A finding is put only on an own Object, Relation or Layer: on a description (`at: "description"`) or on an instance (`at: "instance"`) whose description has `own: true`. A placement is never an addressee, even an own one, and a foreign one even less so: it is named in the `params` of the message of a finding on an own element. For example, a foreign Relation breaks a rule: the own Object at its end gets the finding; a placement is wrong: its Object gets it, or, if the Layer is own, the Layer itself, and the message names the Layer and the variant number.
- **A Layer managed by a plugin.** A Layer description is the same as for an Object and a Relation: the plugin gives the types of its attributes and the layout, may explain it and judge it by project rules. Whether it is own is decided by the same definition above.
- **Invalid answer.** Another addressee, an unknown `at`, a number outside the list, a missing or unknown `level`: the whole check of this plugin is considered failed: `rules-unchecked` goes into the list.
- **What is in the model.** The core assembles it in steps and goes no further than them:
  1. all own descriptions and instances;
  2. every Relation with at least one own end;
  3. both ends of every Relation from steps 1 and 2;
  4. all variants of every Object from steps 1–3, on all Layers;
  5. for every variant from step 4, the chain of parent variants up to the Layer itself, their Objects and the Layer itself;
  6. the descriptions of all instances that got in.

  An Object that got in only at step 5 does not add its other variants and Relations. So `parent` is always in the list, and of such an Object only the variants that contain something from step 4 are visible.
- **What is not there.** Broken things: descriptions with a repeated id, instances with a repeated id or a description not found, Relations with such an end or a missing one, variants with a broken `in`, the same number or in a nesting cycle, together with everything inside them. Each already has its own error; the rule will check it once it is fixed.
- **Order.** Descriptions by `ref`, instances by file path, variants by the file path of the Layer and then in the [standard order](project-format.md#standard-order).
- With no own descriptions there is no call: a plugin without its own types and attributes has no project rules. The model is not split into batches: a rule may need both ends of a link.

## Line look

`look` receives not instances but distinct inputs: the name of the description, attribute values and `params`. They have no name, id or place of an instance. There is one call per Layer, plugin version and view name; it is not split into batches. Within a call all Relations of this Layer with the same input have one entry, so they have one look, however many lines they have. The order of entries is by the first Relation with such input in the [standard order](project-format.md#standard-order), with equal id by file path. The answer number `i` refers to entry number `i`.

The plugin returns only data: the program draws the line, SVG and CSS from a plugin are not accepted for it. The path of the line is still built by `route`. The program draws selection and marks on top. If a call exceeded the time or memory limit, only the lines of this view on this Layer become ordinary ones, with a mark; other views and the list of findings do not change. A description without `view` has an ordinary line, without a mark.

## Explaining a description

`explain` receives one description (rol) and returns a list of [messages](#messages), one block of Markdown each, shown joined with line breaks; a template may contain line breaks itself. They say how this plugin checks its values and rules and how it shows it. The plugin does not say what the description means for the business: that is said in the rol itself, by its attributes and `description`. The section is optional: without it a reason stands instead of the text, and the documentation and `description` remain.

- **Which descriptions are asked about.** The ones the plugin manages: its [own](#project-model-rules) and those it gives a view, layout, route or setting type to, defaults included. The plugin need not be connected to the project itself for this. Extending a foreign base does not make it own: if the extension lies in another library, inherits no attributes of the plugin and takes nothing from it, the plugin explains only the base. The asker sees this list in `manages`.
- **Broken chain.** The base lies in a library that did not get into the model, so there is no way to learn which attributes are inherited from it. Therefore the plugin of that library is considered to manage all links of the chain that are in the model, and names the reason instead of text.
- **What is passed.** The kind of the description, `ref`, name, `description`, own attributes with types, `params` and `description`, and what the description takes from this plugin. There are no foreign attributes, instances or their values.
- **Several plugins.** Several plugins may manage a description. Each is asked separately, and each speaks only about its own; the program does not compose a common answer.
- **When it is called.** Only on request; checking and showing a Layer do not call it. The common call limits apply, the JSON of the answer is up to 64 KB.
- **If it fails.** An exception, a limit, an answer that is not a list of messages or is larger than 64 KB: a reason stands instead of the text. The list of findings and the diagram do not change. Where a program executes only `std`, the others have a reason instead of text.

## Names of the preinstalled `std` 1.0 plugin

| Section | Names |
|---|---|
| `valueTypes` | `string`, `integer`, `number`, `boolean`, `date` (`YYYY-MM-DD`), `choice` (`params: { values: […] }`) |
| `layouts` | `free` (`params: { auto: layers }`, the default, or `{ auto: grid }`; `place: { x, y }`, `size: { width, height }`) |
| `routes` | `straight`, `orthogonal`, `avoid` |
| `views` | `card`: the instance name and the description name |

`std` has an `explain` section: it says in words which value fits each attribute and whether it is required, how children are arranged, how a line goes and what the card shows.

The shipped `std` has no `lineViews` and `project` sections, so there are no `look` and `project.check` calls either. A `std` of another version follows the common rules of this contract: if it has these sections, they work, within [the same limits](#limits).

Each `std` type has a `required` parameter: with `params: { required: true }` an unfilled value is a finding, without it it is not. Unfilled means there is [no value](project-format.md#no-value) or its text is empty; the type then checks nothing else. `string` accepts any scalar, including a number without quotes: `1234567890` is a text of ten characters; it does not accept a list or a map. An unknown key in `params` or an invalid value of it is a finding on every value of this attribute: otherwise a typo would silently cancel the requirement.

### Message keys of `std`

| Key | Params |
|---|---|
| `params.unknown` | `type`, `expected` (list) |
| `params.required-not-boolean`, `params.choice-values` | |
| `value.required` | |
| `value.not-scalar` | `type` |
| `value.not-integer`, `value.not-number`, `value.not-boolean`, `value.not-date` | `value` |
| `value.not-in-list` | `value`, `values` (list) |
| `place.invalid`, `size.invalid` | |
| `explain.title` | `name` |
| `explain.attributes`, `explain.display` | |
| `explain.attribute-untyped` | `name` |
| `explain.attribute` | `name`, `type`, `kind` (message), `requiredness` (message) |
| `explain.attribute-list` | `name`, `type`, `kind`, `requiredness`, `values` (list) |
| `explain.attribute-broken` | `name`, `type`, `kind`, `problem` (message) |
| `explain.kind.string`, `.integer`, `.number`, `.boolean`, `.date`, `.choice`, `.other` | |
| `explain.required`, `explain.optional` | |
| `explain.layout` | `name`, `auto` (message) |
| `explain.auto-grid`, `explain.auto-layers` | |
| `explain.route` | `name`, `how` (message) |
| `explain.route.straight`, `.orthogonal`, `.avoid`, `.other` | |
| `explain.view` | `name` |
| `explain.setting` | `setting`, `type` |

## Errors

| What happened | When checking | When showing a Layer |
|---|---|---|
| The plugin is unavailable for any reason, or it lacks the name from the reference | A `plugin-unavailable` finding and the unchecked listed | Plain view with a mark |
| Exception, time or memory exceeded | The unchecked listed | Plain view with a mark |
| The answer does not match the types: a different number of elements, a non-finite number, a size smaller than needed, a color, thickness or dashes outside the allowed, an [invalid rule finding](#project-model-rules) | the same | the same |
| View CSS is over the limit | The unchecked listed | Plain view with a mark for all elements of this view |
| HTML of one element is over the limit | Not checked: `render` is called only for showing | Plain view with a mark for this element; the call did not fail, the others are shown as usual |
| Cleaned HTML of an element gives a different tree when parsed again | The same | The same |

If a description does not name `view`, an Object is drawn with the plain view and a Relation as an ordinary line: this is not a failure, there is no mark and no finding.

Plain view: an Object is a rectangle with a name, a Relation is an ordinary line, or a straight one if the route failed; children without a layout are side by side in the standard order. The name is not cut, however long it is: the HTML limit does not apply to the plain view, the interface draws it. The core computes the room for the name before the layout, by the same [upper text estimate](#text-width) as `card`, at the reference width (below), and takes the largest of it and the `measure` answer on each side. So the plain view fits even when the failure happened after the layout.

Width and height. First the parent's layout names the width of each child (`childWidths`), then the view says what height is needed at it (`measure`), and only then the layout places the children (`arrange`). If the layout failed or there is none, the width from the description is taken, and without it the view chooses.

The reference width is the one at which the core computes the room for the plain view:

- if a width is named, that is it;
- if not named (`null`), the width from the `measure` answer;
- if not named and the view did not answer or there is none, 160, as in `std`.

The `content` width is not less than the reference one and is larger only if the content did not fit. `content` is the lower bound for `arrange` on both sides, there is no other; for a container it includes `header`, computed the same way.

### Text width

There is no browser during computation, and the font differs from machine to machine, so nobody knows the exact width of a character. `std`, the plain view and the examples below count the same way: font 14, line 20, a character is at most 20 wide, that is 1.43 of the font size. For this the view sets wrapping between any characters (`line-break: anywhere`), keeps spaces and line breaks (`white-space: pre-wrap`) and makes a tab one space wide (`tab-size: 1`). Then a line takes at least as many characters as computed, and the height is enough.

The estimate is meant for letters, digits, punctuation, ideographs and emoji of ordinary system fonts. It does not hold for rare characters wider than 1.43 of the font size, such as the three-em dash `⸻` or the ligature `﷽`: such text may go outside the frame and be cut off. In the file and in instance values it is intact.

### What a failure breaks

- A process runs one call at a time, so a failure breaks only that one. Calls that were waiting go to a new process.
- When checking, a failed `check` batch makes all values of this plugin version unchecked: its remaining batches are not started, findings of the finished ones do not enter the list. This gives one `values-unchecked` entry with the full list of values, independent of which batches managed to finish. The reason of the failure is that of the failed batch with the lowest [number](#check-batches): batches with lower numbers are run to the end.
- The same with `checkPlaces`, separately from `check`; a failed `checkPlaces` does not cancel the findings of the value check. A failed `project.check` does not affect value checks or other plugins.
- A failed `look` does not change line paths: they are drawn as ordinary ones, with a mark ([rule](#line-look)).
- When showing a Layer, elements of the failed call get the mark, the others are shown as usual. A `childWidths` failure is a layout failure: `arrange` is not called for these parents.

## View HTML and CSS

Of the HTML returned by `render` only what is listed remains. An element not in the list is removed with its content, an attribute not in the list is removed entirely. This is not a failure: there is no mark on the diagram.

A browser, parsing the result, gets the same tree the program wrote, together with the text: a line break at the start of `pre` is not lost. If the markup cannot be written that way (for example, parsing put a heading directly inside a heading), the element gets the plain view with a mark.

| What | Allowed |
|---|---|
| Text and blocks | `div`, `span`, `p`, `br`, `hr`, `h1`–`h6`, `ul`, `ol`, `li`, `dl`, `dt`, `dd`, `blockquote`, `pre`, `code`, `b`, `strong`, `i`, `em`, `u`, `s`, `small`, `sub`, `sup`, `mark` |
| Tables | `table`, `caption`, `colgroup`, `col`, `thead`, `tbody`, `tfoot`, `tr`, `th`, `td` |
| Drawing | `svg`, and inside it `g`, `path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`, `text`, `tspan` |
| Attributes of all elements | `class`, `style`, `title`, `lang`, `dir` |
| Attributes of tables and lists | `colspan`, `rowspan`, `span`, `start`: whole numbers |
| SVG attributes: place and shape | `viewBox`, `width`, `height`, `x`, `y`, `dx`, `dy`, `x1`, `y1`, `x2`, `y2`, `cx`, `cy`, `r`, `rx`, `ry`, `d`, `points`, `transform` |
| SVG attributes: look | `fill`, `fill-opacity`, `fill-rule`, `stroke`, `stroke-width`, `stroke-opacity`, `stroke-dasharray`, `stroke-linecap`, `stroke-linejoin`, `opacity`, `font-size`, `text-anchor`, `dominant-baseline` |

In values of SVG attributes of both rows Latin letters, digits, spaces and the characters `# . , % ( ) + -` are allowed; a value with another character or with `url` in any case is removed together with the attribute. There are no links, images, forms, event handlers, `id` or nesting deeper than 128; anything deeper is removed.

CSS, both the view's `css` and the `style` attribute, is passed unchanged. It acts only inside its element, `@import` does not work in it, the content does not go outside the element's frame. No images or fonts from `url()`, `image-set()` and `@font-face` are loaded, `data:` included; only fonts installed on the machine are available. Images and fonts from a library will appear later, together with the first view that needs them.

## Invariants

- **Duty of a plugin.** The outcome for a batch entry, an answer, valid or not, or an exception, depends only on the entry itself. The entry number, neighbours, their order and count and a repeated call do not affect it. So a batch fails exactly when at least one of its entries fails, and how entries are split into batches does not change the result. A plugin that breaks this is outside the guarantee. For `look` the core also merges identical inputs into one entry, so on one Layer they cannot have different looks.
- The result depends only on the call arguments. There is no state between calls: each call gets a new environment where the module is loaded anew, and nothing can be saved in it for the next call.
- `console` output is discarded and does not reach the log.
- The environment has no files, network, program launching, clock, random numbers, timers, `Intl`, `WebAssembly`, `SharedArrayBuffer` or execution of code from strings. The default language is fixed and does not depend on the machine.
- The same arguments give the same answer on all platforms for the same input; `std` rounds coordinates to 0.01.
- For `std`: the `content` of a child is not violated, places set by the author do not move.

### Check batches

The rule is one for `check` and `checkPlaces`, while each check counts its batches separately: entries of one plugin version go by type or layout name, byte by byte, and then in the order below; each name is split into batches of 5,000 entries, the last one shorter, and the batches of all names are numbered consecutively.

| Check | Order of entries with one name |
|---|---|
| `check` | Instance attributes: file path, group, name. After them view settings: Layer file path, placement, setting name |
| `checkPlaces` | Layer file path, placement; `place` and `size` of one placement are one entry |

Placements are in the [standard order](project-format.md#standard-order), and on a full match by the number of the entry in the file. This is how data is split when read from scratch; with a partial update batches may contain only what changed.

## Limits

| Limit | Value |
|---|---|
| Time of one call | 10 s |
| Memory per plugin process: heap / buffers | 512 MB / 128 MB |
| Entries in a `check` or `checkPlaces` [batch](#check-batches) | 5,000 |
| Project model for `project.check` | No separate limit: call time and memory apply |
| Entries of one `look` | No separate limit: call time and memory apply |
| HTML of one element / view CSS | 64 KB / 256 KB |
| `explain` answer / plugin documentation / one message catalog | 64 KB / 1 MB / 1 MB |

## Examples

Where a program executes only `std`, both examples give `plugin-unavailable`, `values-unchecked` and `rules-unchecked` entries; the contract does not change because of this. `id`s are shortened, everything else in the files is complete.

What the examples do not show: `lock.rol` and the copies. Before showing and checking, the program puts verified copies of `std` and, in the first example, `net` into `dependencies/`, and their hashes into `lock.rol`. The author keeps `lock.rol` in git.

The common part lies with each plugin in its own file `plugins/common.ts`:

```ts
// plugins/common.ts
import type { Params, Value } from "@rol/plugin-api";

export const text = (v: Value | null | undefined) => (v?.kind === "scalar" ? v.text : "");
export const param = (p: Params, name: string) =>
  text(p?.kind === "map" ? p.entries.find(([key]) => key === name)?.[1] : null);
export const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** Upper estimate: line 20, a character at most 20 wide. Holds together with the TEXT style. */
export const CHAR = 20, LINE = 20;
export const TEXT =
  "font: 14px/20px sans-serif; white-space: pre-wrap; line-break: anywhere; tab-size: 1;";
/** How many lines the text takes in a strip of width width; an empty one takes one. */
export const lineCount = (s: string, width: number) =>
  s.split(/[\n\v\f\x85\u{2028}\u{2029}]/u).reduce((sum, part) =>
    sum + Math.max(1, Math.ceil([...part].length / Math.floor(width / CHAR))), 0);
```

### A Relation connects only Objects with the required attribute

The `net` library version 1.0 consists of `project.rol` and a `plugins/` folder with the files `net.ts`, `common.ts`, `messages/en.json` and `README.md`. It lies in a registry folder next to the project.

The plugin has `plugins/README.md`:

```md
# net
Rules of a secure network: a secure link connects only what is ready for it.

## Attribute types
Both are marks: the attribute in the description carries the meaning itself. They have no
value and no `params`; a value written in an instance is an error.
- `secure`: for an Object description: it may be connected by a secure link.
- `onlySecure`: for a Relation description: this is a secure link.

## Rule
At each end of a Relation with `onlySecure` the Object description must have an attribute of
type `secure`. If not, it is an error on this Relation, one for each such Object. The names of
the attributes themselves do not matter. The rule applies when the project connected `net` itself.

## Views
No settings and no `params`.
- `secureCard`: for an Object: the instance name in a green frame. The width comes from the
  description or the layout, otherwise 160; the height follows the text.
- `secureLine`: for a Relation: a green dashed line of thickness 3. The view does not affect the rule.
```

```yaml
# ../libraries/net@1.0/project.rol
format: 1
name: net
plugin: plugins/net.ts
```

A project connects it and uses its types in its descriptions.

```yaml
# project.rol
format: 1
name: demo
registries: { team: ../libraries }
libraries:
  - { name: std, version: "1.0" }
  - { name: net, version: "1.0", registry: team }

# objects/vault.rol
id: 11aa…
name: Storage
attributes:
  - name: secure
    description: Ready for a secure link
    type: net@1.0/secure
view: net@1.0/secureCard

# objects/service.rol (no secure attribute)
id: 12ab…
name: Service
view: std@1.0/card

# relations/secure-link.rol
id: 22bb…
name: Secure link
attributes:
  - name: onlySecure
    description: Connects only what is ready for a secure link
    type: net@1.0/onlySecure
view: net@1.0/secureLine

# layers/scheme.rol (default layout, free from std)
id: 88aa…
name: Scheme

# instances/archive.rol
id: 44dd…
name: Archive
type: 11aa…

# instances/mail.rol
id: 55ee…
name: Mail
type: 12ab…

# instances/link.rol
id: 33cc…
name: Export
type: 22bb…
ends: [ 44dd…, 55ee… ]

# instances/map.rol
id: 99bb…
name: Exchange
type: 88aa…
objects:
  - { id: 44dd…, place: { x: 40, y: 40 } }
  - { id: 55ee…, place: { x: 320, y: 40 } }
relations: [ 33cc… ]
```

The meaning is carried by the attribute in the description and its `description`, no value in the instance is needed. The plugin only enforces this meaning: it checks the ends and draws the frame and the line.

The catalog `plugins/messages/en.json`:

```json
{
  "mark.has-value": "this is a mark, it has no value",
  "end.not-secure": "onlySecure: the end \"{name}\" has no secure attribute"
}
```

```ts
// plugins/net.ts
import type { Model, Plugin, ValueType, View } from "@rol/plugin-api";
import { CHAR, LINE, TEXT, escapeHtml, lineCount } from "./common.ts";

const mark: ValueType = {
  check: (batch) => batch.flatMap(({ value }, index) =>
    value === null ? [] : [{ index, message: { key: "mark.has-value", params: {} } }]),
};
const has = (m: Model, i: number, type: string) =>
  m.descriptions[m.instances[i].description].attributes.some((a) => a.type === type);

/** A name in a frame of 2 with padding 4 and 8: they take 20 in width and 12 in height. */
const secureCard: View = {
  css: `.c { ${TEXT} box-sizing: border-box; padding: 4px 8px; border: 2px solid #1a7f37; }`,
  measure: (batch) => batch.map((c) => {
    const width = Math.max(c.width ?? 160, CHAR + 20);
    return { width, height: lineCount(c.name, width - 20) * LINE + 12 };
  }),
  render: (batch) => batch.map((c) =>
    `<div class="c" style="width:${c.size.width}px;height:${c.size.height}px">${escapeHtml(c.name)}</div>`),
};

export default {
  api: 1,
  valueTypes: { secure: mark, onlySecure: mark },
  project: {
    check: (m) => m.instances.flatMap((relation, index) =>
      relation.ends === null || !has(m, index, "onlySecure") ? [] :
        [...new Set(relation.ends)].filter((end) => !has(m, end, "secure")).map((end) => ({
          at: "instance" as const, index, level: "error" as const,
          message: { key: "end.not-secure", params: { name: m.instances[end].name } },
        }))),
  },
  lineViews: {
    secureLine: { look: (batch) => batch.map(() => ({ color: "#1a7f37", width: 3, dash: [8, 4] })) },
  },
  views: { secureCard },
} satisfies Plugin;
```

1. The core reads the files. It does not know what `secure` and `onlySecure` mean.
2. The type `secure` or `onlySecure` gets one entry per instance, `value` is `null`, there are no findings.
3. The project connected `net` itself, so `project.check` is called. "Mail" is a foreign Object: it got into the model as an end of an own Relation, with empty `attributes` in its description.
4. The list has `rule-violated` at `instances/link.rol` with the message `end.not-secure` and `name: "Mail"`, which the English catalog renders as `onlySecure: the end "Mail" has no secure attribute`. The plugin named the level `error`, so CI does not pass.
5. On the Layer "Exchange", "Archive" is drawn by `secureCard`: a name in a green frame, 160 by 64, the default size in `free`; the view itself needs only height 32. The program draws the line: green, thickness 3, dashed. The violation does not prevent showing.

### Required text inside an ellipse

The project's own plugin: the files `note.ts`, `common.ts`, `messages/en.json` and `README.md` in the `plugins/` folder; a reference to it is the name alone. `README.md`:

```md
# note
Notes: text inside an ellipse.

## Attribute type
`caption` is the text of a note. `params`, both optional:
- `required: true`: the text is needed: no attribute or an empty one is an error. Not needed by default.
- `minLength`: the least number of characters, 0 by default. A shorter text is an error;
  an unfilled one is not checked for length.

## View
`captionEllipse`: for an Object: an ellipse with the text of the attribute declared in the
project itself under the name `caption`. It does not show the instance name; with no text the
ellipse is empty. The width comes from the description or the layout, otherwise 160; the height
grows so that the text fits. No settings and no `params`. It does not suit Objects that have
others inside: the children would cover the text.

The plugin checks no project-wide rules.
```

```yaml
# project.rol
format: 1
name: notes
libraries:
  - { name: std, version: "1.0" }
plugin: plugins/note.ts

# objects/note.rol
id: 66ff…
name: Note
attributes:
  - name: caption
    description: Text of the note
    type: { use: caption, params: { required: true, minLength: 10 } }
view: captionEllipse
size: { width: 240, height: 100 }

# layers/board.rol
id: 88cd…
name: Board

# instances/note.rol
id: 77ab…
name: First note
type: 66ff…
project:
  caption: Check the backup by Friday

# instances/board.rol
id: 99ef…
name: Week plan
type: 88cd…
objects:
  - { id: 77ab…, place: { x: 40, y: 40 } }
```

The catalog `plugins/messages/en.json`:

```json
{
  "text.required": "text is required",
  "text.too-short": "at least {min} characters are needed, now {length}"
}
```

```ts
// plugins/note.ts
import type { Plugin, ViewContent } from "@rol/plugin-api";
import { CHAR, LINE, TEXT, escapeHtml, lineCount, param, text } from "./common.ts";

const caption = (c: ViewContent) => text(c.attributes.project?.caption);
/** Side of the rectangle inside the ellipse: a border of 1 on two sides, then √2 times smaller. */
const inner = (side: number) => Math.floor((side - 2) / Math.SQRT2);
const outer = (side: number) => Math.ceil(side * Math.SQRT2) + 2;

export default {
  api: 1,
  valueTypes: {
    caption: {
      check: (batch) => batch.flatMap(({ value, params }, index) => {
        const length = [...text(value)].length;
        const min = Number(param(params, "minLength") || 0);
        if (length === 0) {
          return param(params, "required") === "true" ? [{ index, message: { key: "text.required", params: {} } }] : [];
        }
        const short = { key: "text.too-short", params: { min: String(min), length: String(length) } };
        return length < min ? [{ index, message: short }] : [];
      }),
    },
  },
  views: {
    captionEllipse: {
      css: `.e { box-sizing: border-box; display: flex; align-items: center; justify-content: center;
                 border: 1px solid #555; border-radius: 50%; }
            .t { ${TEXT} text-align: center; }`,
      measure: (batch) => batch.map((c) => {
        const width = Math.max(c.width ?? 160, outer(CHAR));
        return { width, height: outer(lineCount(caption(c), inner(width)) * LINE) };
      }),
      render: (batch) => batch.map((c) =>
        `<div class="e" style="width:${c.size.width}px;height:${c.size.height}px">` +
        `<div class="t" style="width:${inner(c.size.width)}px">${escapeHtml(caption(c))}</div></div>`),
    },
  },
} satisfies Plugin;
```

1. `caption` is written and is not shorter than 10 characters: no findings. On the Layer "Week plan", at width 240 from the description a line takes at least 8 characters, 4 lines are allotted for 26 characters, the ellipse is 240 by 116: the content needs more than the 100 from the description.
2. `caption: Too few`: `value-invalid` on this value: `text.too-short` with `min: "10"` and `length: "7"`, in English "at least 10 characters are needed, now 7".
3. The attribute is absent or has no value, for example `caption: null`: the type gets `null`; `value-invalid` positioned at the start of the instance file: `text.required`. The project opens, the ellipse is empty.
4. The plugin is broken:

| What failed | In the list | On the Layer |
|---|---|---|
| The module did not load | The reason is `plugin-unavailable`, the position is the `plugin` field. With it, one entry each: `values-unchecked` with all `caption`s, unfilled ones included, and `rules-unchecked`, as it is unknown whether there is a `project` section | A rectangle with the name and a mark |
| Only `check` | One `values-unchecked` with all `caption`s, unfilled ones included | The ellipse: `measure` and `render` are other calls |
| Only `measure` or `render` | Nothing: checking does not call them | A rectangle with the name and a mark |

The view gets the attributes from the core and keeps spaces and line breaks, so the text on the diagram is the same as in the file, within the [width estimate](#text-width). The plugin escapes markup characters itself. The view is not meant for a container: the children would cover the text in the middle of the ellipse.

## Versioning

`api` is the major version. A new optional section or field is a compatible change. A new value on the input of a plugin that it is not ready for is incompatible and needs a new major version. The previous major version is supported for one more major version of ROL.

Before ROL version 1.0 the promise does not apply, and `api` stays `1` even with an incompatible change. There are five such changes:

- `check` of a value type gets `value: null` for an unfilled attribute, there were no such entries before. A handler that reads `value.kind` right away will throw on `null`, and all values of the plugin will become unchecked. So every handler first checks for `null` and decides whether it is a finding.
- `project.check` names `level` in every finding, there was no such field before. An answer without `level` is invalid: instead of violations the list has one `rules-unchecked`. There is no default level.
- Attribute groups of libraries come with the version, `base@1.5`; before they came without it.
- `project.check` puts a finding only on a description or an instance: an Object, Relation or Layer. `at: "variant"` used to be accepted, now such an answer is invalid.
- `message` of a finding and the answer of `explain` are [messages](#messages) with keys; they used to be text, and a text answer is now invalid.

There are no released plugins yet. `std` is released with the `null` check from the start, the shipped `std` has no `project` section.
