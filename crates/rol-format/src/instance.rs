//! Instance file from `instances/`.

use crate::fields::{Fields, Issues, element_root, scalar, text};
use crate::message::Message;
use crate::types::{
    Id, Node, NodeValue, Parsed, Position, Spanned, TypeRef, VariantRef, is_library_name,
    is_version,
};

/// Values of one group: `library@version`, `project` or `own`.
#[derive(Debug, Clone, PartialEq)]
pub struct ValueGroup {
    pub name: Spanned<String>,
    /// `None` means there is no value.
    pub values: Vec<(Spanned<String>, Option<Node>)>,
}

/// Placement of an Object on a Layer.
#[derive(Debug, Clone, PartialEq)]
pub struct Placement {
    pub id: Spanned<Id>,
    pub variant: u32,
    pub parent: Option<Spanned<VariantRef>>,
    /// `in` is written but malformed: where the variant is nested is unknown.
    pub parent_invalid: bool,
    pub place: Option<Node>,
    pub size: Option<Node>,
    pub view: Vec<(Spanned<String>, Option<Node>)>,
    /// Number of the entry in the objects list, from 1: invalid entries are counted.
    pub entry: u32,
    pub at: Position,
}

/// Line of a Relation on a Layer.
#[derive(Debug, Clone, PartialEq)]
pub struct LineDecl {
    pub ends: [Spanned<VariantRef>; 2],
    pub from: Option<Spanned<VariantRef>>,
    pub points: Vec<(f64, f64)>,
    pub at: Position,
}

/// Relation on a Layer: id or `{ id, lines }`.
#[derive(Debug, Clone, PartialEq)]
pub struct RelationEntry {
    pub id: Spanned<Id>,
    pub lines: Vec<LineDecl>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Instance {
    pub id: Spanned<Id>,
    /// Empty text when the name is absent or invalid.
    pub name: Spanned<String>,
    pub r#type: Option<Spanned<TypeRef>>,
    pub groups: Vec<ValueGroup>,
    /// An invalid end keeps its place without an id.
    pub ends: Option<Spanned<Vec<Spanned<Option<Id>>>>>,
    pub objects: Option<Spanned<Vec<Placement>>>,
    pub relations: Vec<RelationEntry>,
    /// The relations key is written, even if as an empty list.
    pub relations_written: bool,
}

pub fn parse_instance(bytes: &[u8]) -> Parsed<Instance> {
    let mut issues = Issues::default();
    let value = element_root(bytes, &mut issues).and_then(|f| read(f, &mut issues));
    issues.finish(value)
}

fn read(mut fields: Fields, issues: &mut Issues) -> Option<Instance> {
    let at = fields.at();
    let id = fields.required("id", issues, Id::parse);
    let name = fields.required("name", issues, text);
    let r#type = fields.required("type", issues, TypeRef::parse);
    let ends = ends(&mut fields, issues);
    let objects = fields.list("objects", issues).map(|list| Spanned {
        at: list.at,
        value: list
            .value
            .into_iter()
            .zip(1..)
            .filter_map(|(node, entry)| placement(node, entry, issues))
            .collect(),
    });
    let listed = fields.list("relations", issues);
    let relations_written = listed.is_some();
    let relations = match listed {
        Some(list) => list
            .value
            .into_iter()
            .filter_map(|node| relation(node, issues))
            .collect(),
        None => Vec::new(),
    };
    let mut groups = Vec::new();
    for (key, node) in fields.rest() {
        if !is_group_name(&key.value) {
            issues.unknown(&key);
            continue;
        }
        if node.is_null() {
            continue;
        }
        match node.value {
            NodeValue::Map(entries) => groups.push(ValueGroup {
                name: key,
                values: entries
                    .into_iter()
                    .map(|(k, v)| (k, (!v.is_null()).then_some(v)))
                    .collect(),
            }),
            _ => issues.invalid(
                node.at,
                Message::FieldNotMap {
                    field: key.value.clone(),
                },
            ),
        }
    }
    Some(Instance {
        id: id?,
        name: name.unwrap_or(Spanned {
            value: String::new(),
            at,
        }),
        r#type,
        groups,
        ends,
        objects,
        relations,
        relations_written,
    })
}

fn is_group_name(name: &str) -> bool {
    name == "project"
        || name == "own"
        || name
            .split_once('@')
            .is_some_and(|(library, version)| is_library_name(library) && is_version(version))
}

fn ends(fields: &mut Fields, issues: &mut Issues) -> Option<Spanned<Vec<Spanned<Option<Id>>>>> {
    let list = fields.list("ends", issues)?;
    let value = list
        .value
        .into_iter()
        .map(|node| {
            let at = node.at;
            let value = scalar(node, "ends", issues, Id::parse).map(|id| id.value);
            Spanned { value, at }
        })
        .collect();
    Some(Spanned { value, at: list.at })
}

fn placement(node: Node, entry: u32, issues: &mut Issues) -> Option<Placement> {
    let at = node.at;
    let mut item = Fields::of(node, "objects", issues)?;
    let id = item.required("id", issues, Id::parse);
    let variant = item.text("variant", issues, |t| {
        t.parse::<u32>().ok().filter(|n| *n >= 1)
    });
    let written = item.written("in");
    let parent = item.text("in", issues, VariantRef::parse);
    let parent_invalid = written && parent.is_none();
    let place = item.take("place");
    let size = item.take("size");
    let view = match item.take("view") {
        Some(node) => match node.value {
            NodeValue::Map(entries) => entries
                .into_iter()
                .map(|(k, v)| (k, (!v.is_null()).then_some(v)))
                .collect(),
            _ => {
                issues.invalid(
                    node.at,
                    Message::FieldNotMap {
                        field: "view".to_owned(),
                    },
                );
                Vec::new()
            }
        },
        None => Vec::new(),
    };
    item.finish(issues);
    Some(Placement {
        id: id?,
        variant: variant.map_or(1, |v| v.value),
        parent,
        parent_invalid,
        place,
        size,
        view,
        entry,
        at,
    })
}

fn relation(node: Node, issues: &mut Issues) -> Option<RelationEntry> {
    if !matches!(node.value, NodeValue::Map(_)) {
        let id = scalar(node, "relations", issues, Id::parse)?;
        return Some(RelationEntry {
            id,
            lines: Vec::new(),
        });
    }
    let mut item = Fields::of(node, "relations", issues)?;
    let id = item.required("id", issues, Id::parse);
    let lines = match item.list("lines", issues) {
        Some(list) => list
            .value
            .into_iter()
            .filter_map(|node| line(node, issues))
            .collect(),
        None => Vec::new(),
    };
    item.finish(issues);
    Some(RelationEntry { id: id?, lines })
}

fn line(node: Node, issues: &mut Issues) -> Option<LineDecl> {
    let at = node.at;
    let mut item = Fields::of(node, "lines", issues)?;
    let ends: Option<[Spanned<VariantRef>; 2]> = match item.list("ends", issues) {
        Some(list) => {
            let two = list.value.len() == 2;
            let refs: Vec<_> = list
                .value
                .into_iter()
                .filter_map(|n| scalar(n, "ends", issues, VariantRef::parse))
                .collect();
            let found = <[_; 2]>::try_from(refs).ok().filter(|_| two);
            if found.is_none() {
                issues.invalid(list.at, Message::LineEndsCount {});
            }
            found
        }
        None => {
            issues.invalid(at, Message::LineEndsMissing {});
            None
        }
    };
    let from = item.text("from", issues, VariantRef::parse);
    let points = match item.list("points", issues) {
        Some(list) => list
            .value
            .into_iter()
            .filter_map(|n| point(n, issues))
            .collect(),
        None => Vec::new(),
    };
    item.finish(issues);
    Some(LineDecl {
        ends: ends?,
        from,
        points,
        at,
    })
}

fn point(node: Node, issues: &mut Issues) -> Option<(f64, f64)> {
    let mut item = Fields::of(node, "points", issues)?;
    let number = |t: &str| t.parse::<f64>().ok().filter(|n| n.is_finite());
    let x = item.required("x", issues, number);
    let y = item.required("y", issues, number);
    item.finish(issues);
    Some((x?.value, y?.value))
}
