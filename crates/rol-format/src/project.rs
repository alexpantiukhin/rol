//! `project.rol` and `lock.rol`: read part by part.

use crate::fields::{Fields, Issues, scalar, text};
use crate::message::Message;
use crate::types::{
    Issue, IssueCode, Node, NodeValue, Parsed, Position, Spanned, is_library_name, is_version,
};

const FORMAT: u32 = 1;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FailOn {
    Error,
    Warning,
}

#[derive(Debug, Clone, PartialEq)]
pub enum LibrarySource {
    Registry(String),
    Git(String),
}

#[derive(Debug, Clone, PartialEq)]
pub struct LibraryDecl {
    pub name: Spanned<String>,
    pub version: Spanned<String>,
    pub source: Option<LibrarySource>,
}

/// A `limits` entry: what is measured, the largest value and the finding level.
#[derive(Debug, Clone, PartialEq)]
pub struct LimitDecl {
    pub measure: Spanned<String>,
    pub max: u32,
    pub level: FailOn,
}

#[derive(Debug, Clone, PartialEq)]
pub struct ProjectFile {
    pub format: u32,
    pub name: Option<Spanned<String>>,
    pub libraries: Vec<LibraryDecl>,
    /// Registry name and the path of its folder.
    pub registries: Vec<(Spanned<String>, Spanned<String>)>,
    pub plugin: Option<Spanned<String>>,
    /// The `plugin` field is written but invalid: this does not mean there is no plugin.
    pub plugin_invalid: bool,
    pub fail_on: Option<Spanned<FailOn>>,
    pub limits: Vec<LimitDecl>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct LockEntry {
    pub name: Spanned<String>,
    pub version: Spanned<String>,
    pub hash: Spanned<String>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct LockFile {
    pub format: u32,
    pub libraries: Vec<LockEntry>,
}

/// A map with a known format version.
fn versioned_root(bytes: &[u8], issues: &mut Issues) -> Option<Fields> {
    let root = match crate::tree::parse_tree(bytes) {
        Ok(root) => root,
        Err(issue) => {
            issues.push(issue);
            return None;
        }
    };
    let mut fields = match root {
        Some(Node {
            value: NodeValue::Map(entries),
            at,
        }) => Fields::new(entries, at),
        other => {
            let at = other.map_or(Position::START, |n| n.at);
            issues.invalid(at, Message::RootNotMap {});
            return None;
        }
    };
    match fields.take("format") {
        None => issues.invalid(fields.at(), Message::FormatMissing {}),
        Some(node) => {
            let known = matches!(&node.value, NodeValue::Scalar { text, .. }
                if text.parse() == Ok(FORMAT));
            if !known {
                issues.push(Issue {
                    code: IssueCode::FormatUnsupported,
                    at: node.at,
                    message: Message::FormatUnknown {},
                });
                return None;
            }
        }
    }
    Some(fields)
}

fn library_name(value: &str) -> Option<String> {
    is_library_name(value).then(|| value.to_owned())
}

fn version(value: &str) -> Option<String> {
    is_version(value).then(|| value.to_owned())
}

pub fn parse_project(bytes: &[u8]) -> Parsed<ProjectFile> {
    let mut issues = Issues::default();
    let value = versioned_root(bytes, &mut issues).map(|f| project(f, &mut issues));
    issues.finish(value)
}

fn project(mut fields: Fields, issues: &mut Issues) -> ProjectFile {
    let name = fields.required("name", issues, library_name);
    let libraries = match fields.list("libraries", issues) {
        Some(list) => list
            .value
            .into_iter()
            .filter_map(|node| library(node, issues))
            .collect(),
        None => Vec::new(),
    };
    let mut registries = Vec::new();
    if let Some(node) = fields.take("registries") {
        match node.value {
            NodeValue::Map(entries) => {
                for (key, value) in entries {
                    if value.is_null() {
                        continue;
                    }
                    if let Some(path) = scalar(value, "registries", issues, |t| {
                        (!t.is_empty()).then(|| t.to_owned())
                    }) {
                        registries.push((key, path));
                    }
                }
            }
            _ => issues.invalid(
                node.at,
                Message::FieldNotMap {
                    field: "registries".to_owned(),
                },
            ),
        }
    }
    let written = fields.take("plugin");
    let had_plugin = written.is_some();
    let plugin = written.and_then(|node| scalar(node, "plugin", issues, plugin_path));
    let plugin_invalid = had_plugin && plugin.is_none();
    let fail_on = fields
        .take("check")
        .and_then(|node| Fields::of(node, "check", issues))
        .and_then(|mut check| {
            let value = check.text("failOn", issues, level);
            check.finish(issues);
            value
        });
    let limits = limits(&mut fields, issues);
    fields.finish(issues);
    ProjectFile {
        format: FORMAT,
        name,
        libraries,
        registries,
        plugin,
        plugin_invalid,
        fail_on,
        limits,
    }
}

/// A `.ts` file inside `plugins/`, path from the project folder.
fn plugin_path(value: &str) -> Option<String> {
    let inside = value.starts_with("plugins/")
        && value.ends_with(".ts")
        && !value.contains('\\')
        && value
            .split('/')
            .all(|part| !matches!(part, "" | "." | ".."));
    inside.then(|| value.to_owned())
}

fn level(value: &str) -> Option<FailOn> {
    match value {
        "error" => Some(FailOn::Error),
        "warning" => Some(FailOn::Warning),
        _ => None,
    }
}

fn library(node: Node, issues: &mut Issues) -> Option<LibraryDecl> {
    let at = node.at;
    let mut item = Fields::of(node, "libraries", issues)?;
    let name = item.required("name", issues, library_name);
    let version = item.required("version", issues, version);
    let mut invalid_source = false;
    let mut source_field = |key: &str, item: &mut Fields, issues: &mut Issues| {
        let node = item.take(key)?;
        let value = scalar(node, key, issues, text);
        invalid_source |= value.is_none();
        value
    };
    let registry = source_field("registry", &mut item, issues);
    let git = source_field("git", &mut item, issues);
    item.finish(issues);
    if invalid_source {
        return None;
    }
    let source = match (registry, git) {
        (Some(_), Some(_)) => {
            issues.invalid(at, Message::LibraryTwoSources {});
            return None;
        }
        (Some(registry), None) => Some(LibrarySource::Registry(registry.value)),
        (None, Some(git)) => Some(LibrarySource::Git(git.value)),
        // Only the shipped std lives without a source; whether this is its version, "Libraries" knows.
        (None, None) => {
            if name.as_ref().is_some_and(|n| n.value != "std") {
                issues.invalid(at, Message::LibraryNoSource {});
                return None;
            }
            None
        }
    };
    Some(LibraryDecl {
        name: name?,
        version: version?,
        source,
    })
}

fn limits(fields: &mut Fields, issues: &mut Issues) -> Vec<LimitDecl> {
    const MEASURES: [&str; 4] = [
        "relationsPerObject",
        "elementsPerLayer",
        "nestingDepth",
        "childrenPerObject",
    ];
    let Some(node) = fields.take("limits") else {
        return Vec::new();
    };
    let NodeValue::Map(entries) = node.value else {
        issues.invalid(
            node.at,
            Message::FieldNotMap {
                field: "limits".to_owned(),
            },
        );
        return Vec::new();
    };
    entries
        .into_iter()
        .filter_map(|(measure, value)| {
            if !MEASURES.contains(&measure.value.as_str()) {
                issues.unknown(&measure);
                return None;
            }
            if value.is_null() {
                return None;
            }
            let mut item = Fields::of(value, "limits", issues)?;
            let max = item.required("max", issues, |t| t.parse::<u32>().ok());
            let written = item.take("level");
            let level = match written {
                Some(node) => scalar(node, "level", issues, level).map(|l| l.value),
                None => Some(FailOn::Warning),
            };
            item.finish(issues);
            Some(LimitDecl {
                measure,
                max: max?.value,
                level: level?,
            })
        })
        .collect()
}

pub fn parse_lock(bytes: &[u8]) -> Parsed<LockFile> {
    let mut issues = Issues::default();
    let value = versioned_root(bytes, &mut issues).map(|mut fields| {
        let libraries = match fields.list("libraries", &mut issues) {
            Some(list) => list
                .value
                .into_iter()
                .filter_map(|node| lock_entry(node, &mut issues))
                .collect(),
            None => {
                issues.invalid(fields.at(), Message::LockNoLibraries {});
                Vec::new()
            }
        };
        fields.finish(&mut issues);
        LockFile {
            format: FORMAT,
            libraries,
        }
    });
    issues.finish(value)
}

fn lock_entry(node: Node, issues: &mut Issues) -> Option<LockEntry> {
    let mut item = Fields::of(node, "libraries", issues)?;
    let name = item.required("name", issues, library_name);
    let version = item.required("version", issues, version);
    let hash = item.required("hash", issues, |t| {
        t.strip_prefix("sha256:")
            .filter(|h| h.len() == 64 && h.bytes().all(|b| b.is_ascii_hexdigit()))
            .map(|_| t.to_owned())
    });
    item.finish(issues);
    Some(LockEntry {
        name: name?,
        version: version?,
        hash: hash?,
    })
}
