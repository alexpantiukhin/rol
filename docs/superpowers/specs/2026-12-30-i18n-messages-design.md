# Design: user-facing messages as i18n keys with parameters

Issue: #2. Target version: 0.3.0.

## Intent

A host application, running in a browser or a similar environment, shows every message of the format parser and of plugins in the user's language. It works only with keys and parameters; no component hands it ready-made text.

## Goals

- Parse issues, plugin findings, plugin explanations and plugin documentation reach the program as a key plus parameters.
- The keys and their parameters are part of the plugin API and of the format description.
- `rol-format` and `std` ship an English catalog. A test fails when a declared key has no catalog entry.

## Non-goals

- Translations other than English.
- A translation or template-rendering library in this repository.
- The program's own finding messages (`values-unchecked` and the like): the program is not in this repository.
- Plural rules: no current message needs them.

## Anti-goals

- A second form that carries ready text next to the key (rejected: the UI would get untranslatable strings).
- English text generated into a catalog from code.

## Constraints

- Plugin code imports only relative paths inside `plugins/` and types from `@rol/plugin-api`; TypeScript is erasable.
- No released plugins exist. Following the versioning rule of plugin-api.md, `api` stays `1` despite the incompatible change.
- Repository content is in English.

## Approaches

1. **Keys declared in code, checked against the catalog** (chosen). Typos and missing parameters fail at compile time; a test compares the declaration with the catalog in both directions. Cost: each key is written twice.
2. Keys as free strings, a test scans the sources. Less code; keys assembled from parts and parameter mistakes slip through.
3. Catalog generated from code. Rejected: the English text would live in code again.

## Decisions made with the user

- Every plugin returns keys only, third-party ones included.
- Documentation stays a Markdown file per language; the program answers with the key `doc`.
- Approach 1.

## Message shape

```ts
export interface Message { key: string; params: Record<string, Param> }
export type Param = string | Message | Param[];
```

- `Problem.message: Message`, `ModelProblem.message: Message`.
- `Explainer.explain(rol): Message[]`. One message is one block of Markdown; the program renders each and joins them with `\n`. A template may contain line breaks: `explain.attributes` and `explain.display` carry the blank lines around their label, so the English result is the same as today.
- `params` is always present, `{}` when there are none.
- A key matches `[a-z0-9]+([.-][a-z0-9]+)*`. `doc` is reserved.
- Keys belong to the plugin that returned them. The program passes on which plugin that is (`library@version` or the project), so plugins need no prefixes.
- Invalid answer: a message without a valid `key` or `params` fails the call the same way a wrong answer type does today. The 64 KB limit of `explain` applies to the JSON of the answer.

## Catalogs

- A JSON file, UTF-8, one flat object: key to template. `{name}` is replaced by the parameter `name`: a string as is, a message rendered the same way, a list as its items joined by `, `. A placeholder with no parameter stays as written.
- Plugin: `plugins/messages/en.json`, other languages `plugins/messages/<tag>.json` (BCP 47, such as `ru` or `pt-BR`). Up to 1 MB each. Like the README it is read without running the plugin.
- A missing catalog or entry is not an error; the program shows the key.
- Parser: `crates/rol-format/messages/en.json`, exported as `pub const MESSAGES_EN: &str`.

## Documentation

- `plugins/README.md` is the English value of the key `doc`; `plugins/README.<tag>.md` are translations. Fallback is `README.md`.
- On a documentation request the program returns `{ key: "doc", params: {} }`. The host takes the text from the file of the user's language. When there is no documentation the program names the reason as today.
- `doc` does not appear in the JSON catalogs.
- project-format.md: `plugins/` may also hold `messages/*.json` and `README.<tag>.md`, and they ship with the plugin.

## rol-format

- `Issue { code, at, message: Message }`. `IssueCode` does not change.
- `Message` is a public enum with named fields, `key() -> &'static str` and `params() -> Vec<(&'static str, String)>`.
- The enum, the keys and the parameter names are declared once through a macro that also yields `Message::DECLARED: &[(&str, &[&str])]` for the catalog test.

| Key | Params | Code |
|---|---|---|
| `file.too-large` | `limit` (MB) | file-unreadable |
| `file.not-utf8` | | file-unreadable |
| `yaml.invalid` | `detail` | file-unreadable |
| `yaml.alias`, `yaml.anchor`, `yaml.tag` | | file-unreadable |
| `yaml.too-deep` | `limit` | file-unreadable |
| `yaml.key-not-scalar` | | file-unreadable |
| `yaml.key-repeated` | `key` | file-unreadable |
| `yaml.many-documents` | | multiple-elements |
| `root.list` | | multiple-elements |
| `root.not-map` | | invalid-structure |
| `field.not-map`, `field.not-list`, `field.invalid`, `field.missing` | `field` | invalid-structure |
| `line.ends-count`, `line.ends-missing` | | invalid-structure |
| `library.two-sources`, `library.no-source` | | invalid-structure |
| `lock.no-libraries` | | invalid-structure |
| `format.missing` | | invalid-structure |
| `format.unknown` | | format-unsupported |
| `key.unknown` | `key` | unknown-key |

`detail` is the diagnostic of the YAML library, English and untranslatable. It is kept because it is the only hint of what is wrong on that line; a catalog may leave it out of the template. Where the library gives no diagnostic, it is an empty string.

## std

- `plugins/messages.ts` declares every key with its parameter names as a runtime object (`as const`) and exports a typed `message(key, params)`; a wrong key or a missing parameter fails `typecheck`. A test compares the object with `en.json`: same keys, same placeholders.
- `plugins/messages/en.json` and `messages.ts` are added to `FILES` in `plugins/std/lib.rs`.
- The English templates keep today's wording.

| Key | Params |
|---|---|
| `params.unknown` | `type`, `expected` (list) |
| `params.required-not-boolean` | |
| `params.choice-values` | |
| `value.required` | |
| `value.not-scalar` | `type` |
| `value.not-integer`, `value.not-number`, `value.not-boolean`, `value.not-date` | `value` |
| `value.not-in-list` | `value`, `values` (list) |
| `place.invalid`, `size.invalid` | |
| `explain.title` | `name` |
| `explain.attributes`, `explain.display` | |
| `explain.attribute-untyped` | `name` |
| `explain.attribute` | `name`, `type`, `kind` (message), `requiredness` (message) |
| `explain.attribute-list` | the same plus `values` (list) |
| `explain.attribute-broken` | `name`, `type`, `kind` (message), `problem` (message) |
| `explain.kind.string`, `.integer`, `.number`, `.boolean`, `.date`, `.choice`, `.other` | |
| `explain.required`, `explain.optional` | |
| `explain.layout` | `name`, `auto` (message) |
| `explain.auto-grid`, `explain.auto-layers` | |
| `explain.route` | `name`, `how` (message) |
| `explain.route.straight`, `.orthogonal`, `.avoid`, `.other` | |
| `explain.view` | `name` |
| `explain.setting` | `setting`, `type` |

The exact set of value messages follows the branches of `values.ts`; a branch not listed gets its own key in the same style.

## Documents and version

- plugin-api.md: message shape, rendering rule, catalogs, documentation key, `explain` answer, the table of `std` keys, the change added to "Versioning", both examples rewritten with catalogs.
- project-format.md: the parser key table, the new files of `plugins/`.
- `index.d.ts`: `Message`, `Param`, the changed signatures.
- Version 0.3.0 in `Cargo.toml`, `Cargo.lock`, `package.json`, `package-lock.json` and the install snippets of both READMEs. The git tag is not part of this work. The `std` library stays `1.0`.

## Testing

- Parser tests assert `key()` and `params()`; a test checks `DECLARED` against `en.json`.
- `std` tests assert keys and params; a test checks the declared object against `en.json`; a test checks that `FILES` ships the catalog.
- Existing checks stay green: `cargo fmt`, `clippy -D warnings`, `cargo test`, `npm run typecheck`, `npm test` (localrunner profile `check`).

## Left to the builder

Module layout, macro form, enum variant names, exact template wording.
