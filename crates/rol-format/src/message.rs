//! Messages of the parser: a key and parameters, the text is in the catalog.

/// English templates of the messages, a JSON object: key to template.
pub const MESSAGES_EN: &str = include_str!("../messages/en.json");

/// Declares the messages, their keys and parameter names in one list.
macro_rules! messages {
    ($($variant:ident = $key:literal { $($param:ident),* }),+ $(,)?) => {
        /// Why something was not read. Keys and parameter names are part of the format contract.
        #[derive(Debug, Clone, PartialEq, Eq)]
        pub enum Message {
            $($variant { $($param: String),* }),+
        }

        impl Message {
            /// Every key with its parameter names.
            pub const DECLARED: &'static [(&'static str, &'static [&'static str])] =
                &[$(($key, &[$(stringify!($param)),*])),+];

            pub fn key(&self) -> &'static str {
                match self {
                    $(Message::$variant { .. } => $key),+
                }
            }

            pub fn params(&self) -> Vec<(&'static str, String)> {
                match self {
                    $(Message::$variant { $($param),* } =>
                        vec![$((stringify!($param), $param.clone())),*]),+
                }
            }
        }
    };
}

messages! {
    FileTooLarge = "file.too-large" { limit },
    FileNotUtf8 = "file.not-utf8" {},
    YamlInvalid = "yaml.invalid" { detail },
    YamlAlias = "yaml.alias" {},
    YamlAnchor = "yaml.anchor" {},
    YamlTag = "yaml.tag" {},
    YamlTooDeep = "yaml.too-deep" { limit },
    YamlKeyNotScalar = "yaml.key-not-scalar" {},
    YamlKeyRepeated = "yaml.key-repeated" { key },
    YamlManyDocuments = "yaml.many-documents" {},
    RootList = "root.list" {},
    RootNotMap = "root.not-map" {},
    FieldNotMap = "field.not-map" { field },
    FieldNotList = "field.not-list" { field },
    FieldInvalid = "field.invalid" { field },
    FieldMissing = "field.missing" { field },
    LineEndsCount = "line.ends-count" {},
    LineEndsMissing = "line.ends-missing" {},
    LibraryTwoSources = "library.two-sources" {},
    LibraryNoSource = "library.no-source" {},
    LockNoLibraries = "lock.no-libraries" {},
    FormatMissing = "format.missing" {},
    FormatUnknown = "format.unknown" {},
    KeyUnknown = "key.unknown" { key },
}
