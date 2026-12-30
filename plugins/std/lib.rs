//! Files of the `std` plugin embedded into the crate: a program puts a copy of them next to a project.

/// Version of the `std` library as `.rol` files name it.
pub const VERSION: &str = "1.0";

macro_rules! files {
    ($($path:literal),+ $(,)?) => {
        &[$(($path, include_bytes!($path).as_slice())),+]
    };
}

/// Paths from the library root and file contents.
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
