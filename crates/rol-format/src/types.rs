//! Common types of the format: positions, values, references and reasons.

use std::fmt;

use crate::message::Message;

/// Position in the text: line and column from 1, column in characters.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct Position {
    pub line: u32,
    pub column: u32,
}

impl Position {
    pub(crate) const START: Position = Position { line: 1, column: 1 };
}

/// A value with the position where it is written.
#[derive(Debug, Clone, PartialEq)]
pub struct Spanned<T> {
    pub value: T,
    pub at: Position,
}

/// Node of a YAML tree.
#[derive(Debug, Clone, PartialEq)]
pub struct Node {
    pub value: NodeValue,
    pub at: Position,
}

#[derive(Debug, Clone, PartialEq)]
pub enum NodeValue {
    /// Source text of a scalar and whether it is quoted (or in block style).
    Scalar {
        text: String,
        quoted: bool,
    },
    List(Vec<Node>),
    Map(Vec<(Spanned<String>, Node)>),
}

impl Node {
    /// "No value": `null`, `~` without quotes or an empty place.
    pub fn is_null(&self) -> bool {
        matches!(&self.value, NodeValue::Scalar { text, quoted: false }
            if matches!(text.as_str(), "" | "~" | "null" | "Null" | "NULL"))
    }
}

/// The reason a file or a field was not read.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum IssueCode {
    FileUnreadable,
    FormatUnsupported,
    InvalidStructure,
    MultipleElements,
    UnknownKey,
}

impl IssueCode {
    /// Issue code.
    pub fn as_str(self) -> &'static str {
        match self {
            IssueCode::FileUnreadable => "file-unreadable",
            IssueCode::FormatUnsupported => "format-unsupported",
            IssueCode::InvalidStructure => "invalid-structure",
            IssueCode::MultipleElements => "multiple-elements",
            IssueCode::UnknownKey => "unknown-key",
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct Issue {
    pub code: IssueCode,
    pub at: Position,
    pub message: Message,
}

/// Result of parsing: what was read and the reasons.
#[derive(Debug, Clone, PartialEq)]
pub struct Parsed<T> {
    pub value: Option<T>,
    pub issues: Vec<Issue>,
}

/// Kind of a description.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Kind {
    Object,
    Relation,
    Layer,
}

/// GUID in the 8-4-4-4-12 form, lower case.
#[derive(Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub struct Id(String);

impl Id {
    pub fn parse(text: &str) -> Option<Id> {
        let bytes = text.as_bytes();
        let valid = bytes.len() == 36
            && bytes.iter().enumerate().all(|(i, b)| match i {
                8 | 13 | 18 | 23 => *b == b'-',
                _ => b.is_ascii_hexdigit(),
            });
        valid.then(|| Id(text.to_ascii_lowercase()))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl fmt::Display for Id {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

/// `[a-z][a-z0-9-]{0,63}`, except the reserved `project` and `own`.
pub fn is_library_name(text: &str) -> bool {
    let mut chars = text.chars();
    chars.next().is_some_and(|c| c.is_ascii_lowercase())
        && text.len() <= 64
        && chars.all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
        && text != "project"
        && text != "own"
}

/// `[0-9A-Za-z][0-9A-Za-z.+-]{0,63}` without `..` and a trailing dot.
pub fn is_version(text: &str) -> bool {
    text.chars()
        .next()
        .is_some_and(|c| c.is_ascii_alphanumeric())
        && text.len() <= 64
        && text
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '+' | '-'))
        && !text.contains("..")
        && !text.ends_with('.')
}

/// `[A-Za-z][A-Za-z0-9_-]*`.
pub fn is_attribute_name(text: &str) -> bool {
    let mut chars = text.chars();
    chars.next().is_some_and(|c| c.is_ascii_alphabetic())
        && chars.all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-'))
}

/// Reference to a description: own is id, a library one is `library@version/id`.
#[derive(Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub struct TypeRef {
    pub library: Option<(String, String)>,
    pub id: Id,
}

impl TypeRef {
    pub fn parse(text: &str) -> Option<TypeRef> {
        match text.split_once('/') {
            None => Some(TypeRef {
                library: None,
                id: Id::parse(text)?,
            }),
            Some((library, id)) => {
                let (name, version) = library.split_once('@')?;
                (is_library_name(name) && is_version(version)).then_some(())?;
                Some(TypeRef {
                    library: Some((name.to_owned(), version.to_owned())),
                    id: Id::parse(id)?,
                })
            }
        }
    }
}

impl fmt::Display for TypeRef {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match &self.library {
            Some((name, version)) => write!(f, "{name}@{version}/{}", self.id),
            None => write!(f, "{}", self.id),
        }
    }
}

/// Which plugin and which name in it the reference names.
#[derive(Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum PluginTarget {
    Library {
        library: String,
        version: String,
        name: String,
    },
    Project {
        name: String,
    },
}

impl PluginTarget {
    pub fn parse(text: &str) -> Option<PluginTarget> {
        let valid_name = |name: &str| is_attribute_name(name);
        match text.split_once('/') {
            None => valid_name(text).then(|| PluginTarget::Project {
                name: text.to_owned(),
            }),
            Some((plugin, name)) => {
                let (library, version) = plugin.split_once('@')?;
                (is_library_name(library) && is_version(version) && valid_name(name)).then(|| {
                    PluginTarget::Library {
                        library: library.to_owned(),
                        version: version.to_owned(),
                        name: name.to_owned(),
                    }
                })
            }
        }
    }

    pub fn name(&self) -> &str {
        match self {
            PluginTarget::Library { name, .. } | PluginTarget::Project { name } => name,
        }
    }
}

impl fmt::Display for PluginTarget {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            PluginTarget::Library {
                library,
                version,
                name,
            } => write!(f, "{library}@{version}/{name}"),
            PluginTarget::Project { name } => f.write_str(name),
        }
    }
}

/// `std@1.0/integer` or `{ use: …, params: … }`.
#[derive(Debug, Clone, PartialEq)]
pub struct PluginRef {
    pub target: PluginTarget,
    pub params: Option<Node>,
}

impl fmt::Display for PluginRef {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        self.target.fmt(f)
    }
}

/// Variant of an Object on a Layer: `id` or `id/number`.
#[derive(Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub struct VariantRef {
    pub id: Id,
    pub variant: u32,
}

impl VariantRef {
    pub fn parse(text: &str) -> Option<VariantRef> {
        let (id, variant) = match text.split_once('/') {
            Some((id, number)) => (id, number.parse().ok().filter(|n| *n >= 1)?),
            None => (text, 1),
        };
        Some(VariantRef {
            id: Id::parse(id)?,
            variant,
        })
    }
}

impl fmt::Display for VariantRef {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}/{}", self.id, self.variant)
    }
}
