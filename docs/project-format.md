# Contract: project file format

Format version: `1`.

## Participants

- Producer: the author and the designer who edit files with a text editor; git branches after a merge. The program itself writes only `lock.rol` and the `dependencies` folder.
- Consumer: the `rol-format` crate and programs that read ROL projects (below, "the program"). The crate does the parsing under this contract; what the program does with the result (references, model, findings) is named here as far as the author of the files needs it.

## Format

Files with the `.rol` extension in UTF-8 (BOM and CRLF are accepted when reading, the program writes without BOM and with LF). Inside is one YAML 1.2 document whose root is a map.

| Rule | Why |
|---|---|
| YAML anchors, aliases and tags are forbidden, a repeated key is a file error | A file from a foreign project must not blow up in memory, and a key must not be readable in two ways |
| A scalar is kept as its source text together with the quoting flag; only whoever knows the meaning of the field turns it into a number or a date | `version: 1.10` must not become `1.1`; the core does not know value types |
| A file larger than 64 MB or with YAML nesting deeper than 64 is considered unreadable | A memory limit for an untrusted file; it is not a limit on project size |

### No value

`null`, `Null`, `NULL` and `~` without quotes and an empty place after a colon mean one thing: there is no value, as if there were no key either. This holds for any key of a file: a field, a group, an attribute, a setting. A required field without a value is a format error. An attribute without a value is unfilled: for the format this is not an error. Only the type of an attribute can require a value, and then the `value-invalid` finding is given by the [plugin](plugin-api.md#required-value), the same for all forms of absence.

- `"null"` in quotes is text, `""` is empty text: these are values.
- The entry in the file stays as it is.
- An unknown key gives `unknown-key` even without a value: the warning refers to the key.
- The rule is about the value of a key as a whole. Inside a list or a map written in an attribute, a setting, `place`, `size` or `params`, `null` is an ordinary scalar with its own text: the plugin knows what it means.

## Project folder

| Path | What is there | In git |
|---|---|---|
| `project.rol` | The main file, reading starts from it | yes |
| `lock.rol` | Library hashes | yes |
| `relations/`, `objects/`, `layers/` | Descriptions, one per file; any subfolders | yes |
| `instances/` | Instances of all three kinds, one per file; any subfolders | yes |
| `plugins/` | Plugin code in TypeScript, its [message catalogs](plugin-api.md#messages) `messages/*.json` and, if there is one, its documentation `README.md` and `README.<tag>.md`; when the project supplies a plugin | yes |
| `dependencies/` | Copies of libraries | no |

In the system folders only `*.rol` files are read (in `plugins/`, `*.ts`, `messages/*.json`, `README.md` and `README.<tag>.md`). Symbolic links are not followed: a file behind a link is reported as unreadable.

**Plugin documentation** is the file `plugins/README.md`, in English, with translations in `plugins/README.<tag>.md`: Markdown in UTF-8, up to 1 MB each; the project files have no field for it. It is desirable and, when present, ships with the plugin together with the message catalogs. If the file is absent, empty or unreadable, there is neither an error nor a warning; on request the program answers that there is no documentation and names the reason. The program answers with the key `doc` ([plugin-api.md](plugin-api.md#documentation)); the text is taken from the file as is and no links are opened from it, so everything needed is in this file.

## Common types

| Type | Written as | Rule |
|---|---|---|
| Id | `5e77c1d2-…` | A GUID in the 8-4-4-4-12 form; case is not distinguished, compared in lower case |
| LibraryName | `base` | `[a-z][a-z0-9-]{0,63}`; only `project` and `own` are reserved |
| Version | `1.5` | `[0-9A-Za-z][0-9A-Za-z.+-]{0,63}`, without `..` and a trailing dot; compared only for equality as text, case-sensitive. The version stands in the name of the copy folder written the same way |
| TypeRef | `a1f0…` or `base@1.5/7c21…` | An own description is an id; a library one is `library@version/id` |
| PluginRef | `std@1.0/integer` or `{ use: std@1.0/choice, params: {…} }` | `library@version/name`; for the plugin of the project itself, the name alone; the core passes `params` to the plugin without parsing them |
| VariantRef | `5e77…` or `5e77…/2` | A variant of an Object on this Layer; without a number, the one numbered 1. If a number repeats within an Object, the reference names one variant, the first with that number in the [standard order](#standard-order) |
| AttributeName | `port` | `[A-Za-z][A-Za-z0-9_-]*` |

## Messages

### Main file `project.rol`

| Field | Type | Required | Description |
|---|---|:---:|---|
| `format` | integer | yes | Format version. No field is an error, the file is read as version 1. An unknown version is an error, the other files are not parsed |
| `name` | LibraryName | yes | Name of the project, also the first part of a type when the project is connected |
| `libraries` | list | no | Connected libraries: `name`, `version` and exactly one source, `registry` (name) or `git` (address). `std` in the shipped version needs no source |
| `registries` | name → path | no | Path of a registry folder; a relative one is counted from the project folder |
| `plugin` | path | no | Entry module of the plugin of this project: a `.ts` file inside `plugins/`, path from the project folder |
| `check.failOn` | `error` or `warning` | no | What CI does not let through. `error` by default; it cannot be loosened |
| `limits` | measure → `{ max, level }` | no | Measures: `relationsPerObject`, `elementsPerLayer`, `nestingDepth`, `childrenPerObject`. `level` is `warning` (default) or `error` |

The main file is read part by part. It is read if there is a YAML map inside and the format version is known. An invalid field gives `invalid-structure` and from then on is treated as absent, including `check.failOn`: `error` applies. The exception is `plugin`: an invalid field does not mean there is no plugin. In `libraries`, `registries` and `limits` only the invalid entry is dropped, the others apply both to checking and to restoring. If the file is absent or not read, there is no model, and the program ends the work with the project with an error. A library's `project.rol` and `lock.rol` are also read part by part, but they do not prevent opening the project even if not read: the error goes into the list of findings.

### Description: `objects/`, `relations/`, `layers/`

| Field | Type | Where | Description |
|---|---|---|---|
| `id`, `name` | Id, text | everywhere, required | |
| `description` | text | everywhere | What this description means. The core stores and returns it without interpreting. An extension does not inherit the text of its base |
| `extends` | TypeRef | everywhere | A base of the same kind |
| `attributes` | list of `{ name, description, type }` | everywhere | `description` is optional text about what the attribute means, the same rule. `type` is a PluginRef; without it the value is not checked and cannot be required |
| `own` | `true` or `false` | everywhere | Whether the author may add their own attributes. If the base allows it, the extension allows it too |
| `view` | PluginRef | Object, Relation | View: for an Object, a name from the plugin section `views`, for a Relation, from `lineViews`. Without `view` an Object is a rectangle with a name and a Relation is an ordinary line, with no finding and no mark |
| `size` | `{ width, height }` | Object | Default size |
| `viewSettings` | list of `{ name, type, default }` | Object | View settings; `name` is an AttributeName, `type` a PluginRef. Values are written in a variant, and only an Object has variants |
| `layout` | PluginRef | Object, Layer | Layout of children; `free` from `std` by default |
| `route` | PluginRef | Relation | Route mode; `avoid` from `std` by default |

**`std` named explicitly.** A type, layout, route or view with a full reference `std@<version>/name` works even when this version is in no `libraries` list: `std` is taken from what ships with the program. This is so only with the shipped version; what is a finding and what is not is set by the `dependency-missing` code. Such a `std` is not connected to the project: it gives no defaults and no project model rules.

The defaults `free` and `avoid` are taken from the version of `std` connected by the checked project. Versions of `std` that came only through libraries give no defaults. If the project has not connected `std` and a description does not name `layout` or `route`, it is a `plugin-unavailable` error. If the project has connected several versions, the first one in the [standard order](#standard-order) is taken; to take another, a description names `layout` or `route` explicitly.

The format does not record whether an attribute is required: the type requires it by its `params`, for the basic types `type: { use: std@1.0/string, params: { required: true } }` ([rule](plugin-api.md#required-value)). A `required` key next to `name` is unknown to the format and gives `unknown-key`.

An extension inherits `view`, `size`, `layout` and `route` and may replace them; `attributes` and `viewSettings` it may only add to. Changing an attribute of the base means declaring its name again in an extension from the same library of the same version: this is `base-attribute-changed`, the declaration of the base applies. The same name in a base from another library or another version is a new attribute in its own group. The format has no "remove attribute" entry: attributes of the base are always part of the result, and an attempt to remove an attribute by repeating its name with any keys is the same error.

### Instance: `instances/`

| Field | Type | Where | Description |
|---|---|---|---|
| `id`, `name`, `type` | Id, text, TypeRef | everywhere, required | |
| `<LibraryName>@<Version>`, `project`, `own` | attribute → value | everywhere | Values by group: the library that declared the attribute, with its version; the project itself; the author's own attributes |
| `ends` | two Ids | Relation, required | Two Objects; the order is preserved |
| `objects` | list of placements | Layer, required | See below; an empty Layer has `[]` |
| `relations` | list | Layer | Relations: an Id or `{ id, lines }` |

An instance has no `description`: the author enters only what the descriptions allow. Such a key is unknown to the format: `unknown-key`.

**The name of a library group** is always `library@version`, as in TypeRef: `base@1.5`. No field has the `@` sign, so the group of library `objects` version 1.0 is `objects@1.0`, while `objects` is placements. A name without a version is not a group: `unknown-key`, the content is kept.

- The version in a group is the one in which the attribute is declared. For an extension it is the version of the base from `extends`, not of the one that extended it.
- A group with a version that is not in the chain of the description holds values without a pair, `value-unpaired`. This happens if the type was moved by hand and the group was not.

**Migration to a new version** (later, with an editor), for example `base@1.5` to `base@2.0`.

**When migration is possible.** `base@2.0` is read, and so are all the descriptions reached by the `extends` chains from those of its descriptions that are migrated to, including ones from other libraries. If any of this is missing, a needed description has a repeated id, or a chain is broken or closed into a cycle, the migration is not performed at all: the reason is named, the files stay as they were. Otherwise the type would become new while the group stayed old, and values would lose their pair. If only a plugin was not obtained or failed, migration is possible and what was not checked is named. If the description itself is absent from the read `base@2.0`, this is no obstacle, see below.

**What changes.** In the `type` of instances and in the `extends` of the project descriptions `base@1.5/…` changes to `base@2.0/…`; if the new version has no such description, the reference stays. Then the description chain of each instance is computed anew in full, with the bases the new version names, and compared with the previous one. Only the group `base@1.5` can move its values, other groups do not change. The first matching row applies; `X` is the description that declared the attribute:

| Value in the group `base@1.5` | What happens to it |
|---|---|
| The previous chain has an unavailable description | It stays, and the author sees this before confirming: there is no way to learn which description the value belonged to |
| `base@2.0` already has a [value](#no-value) with the same name | It stays, and the `base@2.0` value does not change |
| The attribute is declared in `base@1.5/X`, and this description is in the new chain | It stays: the migration did not replace it |
| The attribute is declared in `base@1.5/X`; the new chain does not have this description, but version 2.0 has description `X` | It moves to `base@2.0`; what it belongs to there is [below](#pair-after-migration) |
| The attribute is declared in `base@1.5/X`, and version 2.0 has no description `X` | It stays: the previous reference and the previous group |
| Without a pair; the previous chain has descriptions of `base@1.5`, each replaced by its counterpart from `base@2.0`, and the new chain has no descriptions of `base@1.5` | It moves to `base@2.0` together with the whole group; what it belongs to there is [below](#pair-after-migration) |
| Without a pair in other cases | It stays: the file does not show which description it belonged to |

An entry without a value moves by the same rows and gives way to a value with the same name.

#### Pair after migration

It is looked up as usual, by group and name in the new chain. For a value that moved to `base@2.0`:

| Who declares this name in version 2.0 | What happens to the value |
|---|---|
| The same description `X` | The pair is as before |
| Another description of the new chain: the attribute was removed from `X` and declared, for example, by a new base `base@2.0/Y` | The value becomes a value of that declaration |
| Nobody in the new chain | Without a pair, not lost |

Before confirming, the author sees what will happen to each value and, separately, which values moved to another declaration.

The kind of an instance is set by the kind of its description. If the description is not found, the kind is visible from the file itself: with `ends` it is a Relation, with `objects` or `relations` a Layer, otherwise an Object. This is why `ends` and `objects` are required: an empty Layer stays a Layer even without a description. No `ends` is `relation-ends-invalid`, no `objects` is `invalid-structure`; a Layer without `objects` is considered empty.

| Field of an Object placement | Type | Description |
|---|---|---|
| `id` | Id | The Object instance |
| `variant` | integer from 1 | Variant number; without it, the first |
| `in` | VariantRef | The parent variant; without it, directly on the Layer |
| `place`, `size` | any YAML | Understood by the parent's layout, the core does not parse them |
| `view` | setting → value | View settings of this variant |

| Line field (`lines`) | Type | Description |
|---|---|---|
| `ends` | two VariantRefs | Between which variants the line goes |
| `from` | VariantRef | The common parent of the ends from which the points are counted; without it, the Layer |
| `points` | list of `{ x, y }` | Bend points |

## Standard order

It does not depend on the order of lines in a file, except for placements whose id, variant number and `in` coincide. Placements are sorted by id, then by variant number, then by `in` (those without it come first), and on a full match by the number of the entry in the file; Relations by id; lines by the pair of ends; `libraries` by `name`, then by `version`; comparison is byte by byte. In this order the core walks the nesting when looking for a cycle, the layout arranges Objects without a place, and the program will write files. Keys are written in the order of the tables above, attribute groups byte by byte by name together with the version, attributes in them alphabetically.

## Errors

The crate reports the parsing errors: `file-unreadable`, `format-unsupported`, `invalid-structure`, `multiple-elements`, `unknown-key`. The other codes named here are given by the program. An unreadable file does not prevent reading the others.

### Invalid required fields

If a description or an instance lacks a required field or its value does not match the format, it is `invalid-structure`, and the rest is read:

| Field | What happens next |
|---|---|
| `id` | The file does not enter the model: neither search nor references find it |
| `name` | The file is in the model, the name is empty text |
| `type` of an instance | The instance is in the model, the description is considered not found, its `ref` is empty text |

On `ends` and `objects` see [above](#instance-instances).

## Invariants

- One file is one description or one instance.
- The id of an instance is unique in the project across all kinds, the id of a description in the project or in a library version. A repeat is an error, and where a reference then leads is decided by the program.
- An unknown key is not dropped silently: it gives an `unknown-key` warning.
- The program changes no project file except `lock.rol`.

## Parser messages

The parser gives no text: a reason is a code, a position and a message of a key with parameters. The English templates are in `crates/rol-format/messages/en.json`; how a template is rendered, see [plugin-api.md, "Messages"](plugin-api.md#messages).

| Key | Params | Code |
|---|---|---|
| `file.too-large` | `limit` (MB) | `file-unreadable` |
| `file.not-utf8` | | `file-unreadable` |
| `yaml.invalid` | `detail` | `file-unreadable` |
| `yaml.alias`, `yaml.anchor`, `yaml.tag` | | `file-unreadable` |
| `yaml.too-deep` | `limit` | `file-unreadable` |
| `yaml.key-not-scalar` | | `file-unreadable` |
| `yaml.key-repeated` | `key` | `file-unreadable` |
| `yaml.many-documents` | | `multiple-elements` |
| `root.list` | | `multiple-elements` |
| `root.not-map` | | `invalid-structure` |
| `field.not-map`, `field.not-list`, `field.invalid`, `field.missing` | `field` | `invalid-structure` |
| `line.ends-count`, `line.ends-missing` | | `invalid-structure` |
| `library.two-sources`, `library.no-source` | | `invalid-structure` |
| `lock.no-libraries` | | `invalid-structure` |
| `format.missing` | | `invalid-structure` |
| `format.unknown` | | `format-unsupported` |
| `key.unknown` | `key` | `unknown-key` |

`detail` is the diagnostic of the YAML library: English, not translated, empty when the library gives none. A catalog may leave it out of the template.

## Versioning

`format` is an integer major version. An optional field is added without changing it; removal, renaming and a change of meaning are a new version. A new optional instance field does not clash with groups: the name of a library group always has `@`. A new program reads all previous versions and converts them to the current model when reading. Before program version 1.0 these promises do not apply.
