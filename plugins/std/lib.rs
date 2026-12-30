//! Файлы плагина `std`, вшитые в крейт: программа кладёт их копию рядом с проектом.

/// Версия библиотеки `std`, какой её называют файлы `.rol`.
pub const VERSION: &str = "1.0";

macro_rules! files {
    ($($path:literal),+ $(,)?) => {
        &[$(($path, include_bytes!($path).as_slice())),+]
    };
}

/// Пути от корня библиотеки и содержимое файлов.
pub const FILES: &[(&str, &[u8])] = files![
    "LICENSE",
    "project.rol",
    "plugins/README.md",
    "plugins/avoid.ts",
    "plugins/card.ts",
    "plugins/explain.ts",
    "plugins/free.ts",
    "plugins/lines.ts",
    "plugins/params.ts",
    "plugins/std.ts",
    "plugins/values.ts",
];
