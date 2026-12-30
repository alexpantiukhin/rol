# ROL — Relations Objects Layers

[English](README.md) | **Русский**

ROL — формат текстовых файлов, которыми описывают объекты, их вложенность и связи в разных разрезах (слоях). Файлы лежат в git; читающая их программа проверяет модель и строит по ней схемы.

## Содержание

- [Что здесь](#что-здесь)
- [Подключение](#подключение)
- [Сборка и тесты](#сборка-и-тесты)
- [Лицензия](#лицензия)

## Что здесь

| Путь | Что это |
|---|---|
| `crates/rol-format` | Крейт Rust: разбор файлов `.rol` |
| `plugins/api` | Типы API плагинов на TypeScript, пакет `@rol/plugin-api` |
| `plugins/std` | Базовый плагин `std`: типы значений, раскладка, маршруты, вид; крейт `rol-std` отдаёт его файлы для встраивания |
| `plugins/std-tests` | Тесты плагина |
| `docs/project-format.md` | Описание формата файлов проекта (на английском) |
| `docs/plugin-api.md` | Правила исполнения плагинов (на английском) |

## Подключение

Rust:

```toml
rol-format = { git = "https://github.com/alexpantiukhin/rol", tag = "v0.3.0" }
rol-std = { git = "https://github.com/alexpantiukhin/rol", tag = "v0.3.0" }
```

TypeScript (только типы):

```sh
npm install --save-dev git+https://github.com/alexpantiukhin/rol.git#v0.3.0
```

## Сборка и тесты

```sh
cargo fmt --all --check
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo test --workspace --locked
npm ci
npm run typecheck
npm test
```

## Лицензия

MIT, см. [LICENSE](LICENSE).
