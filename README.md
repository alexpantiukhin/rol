# ROL — Relations Objects Layers

[English](#english) | [Русский](#русский)

<a id="english"></a>

## English

[Русский](#русский)

ROL is a format of text files that describe objects, their nesting and their relations in different views (layers). The files live in git; a program that reads them checks the model and builds diagrams from it.

### What is here

| Path | What it is |
|---|---|
| `crates/rol-format` | Rust crate: parsing of `.rol` files |
| `plugins/api` | TypeScript types of the plugin API, the `@rol/plugin-api` package |
| `plugins/std` | The basic `std` plugin: value types, layout, routes, view; the `rol-std` crate provides its files for embedding |
| `plugins/std-tests` | Tests of the plugin |
| `docs/project-format.md` | Description of the project file format |
| `docs/plugin-api.md` | Plugin execution rules |

### Using it

Rust:

```toml
rol-format = { git = "https://github.com/alexpantiukhin/rol", tag = "v0.2.0" }
rol-std = { git = "https://github.com/alexpantiukhin/rol", tag = "v0.2.0" }
```

TypeScript (types only):

```sh
npm install --save-dev git+https://github.com/alexpantiukhin/rol.git#v0.2.0
```

### Build and tests

```sh
cargo fmt --all --check
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo test --workspace --locked
npm ci
npm run typecheck
npm test
```

### License

MIT, see [LICENSE](LICENSE).

<a id="русский"></a>

## Русский

[English](#english)

ROL — формат текстовых файлов, которыми описывают объекты, их вложенность и связи в разных разрезах (слоях). Файлы лежат в git; читающая их программа проверяет модель и строит по ней схемы.

### Что здесь

| Путь | Что это |
|---|---|
| `crates/rol-format` | Крейт Rust: разбор файлов `.rol` |
| `plugins/api` | Типы API плагинов на TypeScript, пакет `@rol/plugin-api` |
| `plugins/std` | Базовый плагин `std`: типы значений, раскладка, маршруты, вид; крейт `rol-std` отдаёт его файлы для встраивания |
| `plugins/std-tests` | Тесты плагина |
| `docs/project-format.md` | Описание формата файлов проекта (на английском) |
| `docs/plugin-api.md` | Правила исполнения плагинов (на английском) |

### Подключение

Rust:

```toml
rol-format = { git = "https://github.com/alexpantiukhin/rol", tag = "v0.2.0" }
rol-std = { git = "https://github.com/alexpantiukhin/rol", tag = "v0.2.0" }
```

TypeScript (только типы):

```sh
npm install --save-dev git+https://github.com/alexpantiukhin/rol.git#v0.2.0
```

### Сборка и тесты

```sh
cargo fmt --all --check
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo test --workspace --locked
npm ci
npm run typecheck
npm test
```

### Лицензия

MIT, см. [LICENSE](LICENSE).
