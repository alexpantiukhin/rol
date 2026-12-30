//! Laying the tree out into fields: an error in one field does not cancel the others.

use crate::message::Message;
use crate::types::{
    Issue, IssueCode, Node, NodeValue, Parsed, PluginRef, PluginTarget, Position, Spanned,
};

pub(crate) type Entries = Vec<(Spanned<String>, Node)>;

#[derive(Default)]
pub(crate) struct Issues(Vec<Issue>);

impl Issues {
    pub(crate) fn invalid(&mut self, at: Position, message: Message) {
        self.0.push(Issue {
            code: IssueCode::InvalidStructure,
            at,
            message,
        });
    }

    pub(crate) fn push(&mut self, issue: Issue) {
        self.0.push(issue);
    }

    pub(crate) fn unknown(&mut self, key: &Spanned<String>) {
        self.0.push(Issue {
            code: IssueCode::UnknownKey,
            at: key.at,
            message: Message::KeyUnknown {
                key: key.value.clone(),
            },
        });
    }

    pub(crate) fn finish<T>(mut self, value: Option<T>) -> Parsed<T> {
        self.0.sort_by_key(|issue| issue.at);
        Parsed {
            value,
            issues: self.0,
        }
    }
}

/// A map whose fields are taken one by one; what remains are unknown keys.
pub(crate) struct Fields {
    entries: Vec<Option<(Spanned<String>, Node)>>,
    at: Position,
}

impl Fields {
    pub(crate) fn new(entries: Entries, at: Position) -> Fields {
        Fields {
            entries: entries.into_iter().map(Some).collect(),
            at,
        }
    }

    pub(crate) fn of(node: Node, what: &str, issues: &mut Issues) -> Option<Fields> {
        match node.value {
            NodeValue::Map(entries) => Some(Fields::new(entries, node.at)),
            _ => {
                issues.invalid(
                    node.at,
                    Message::FieldNotMap {
                        field: what.to_owned(),
                    },
                );
                None
            }
        }
    }

    pub(crate) fn at(&self) -> Position {
        self.at
    }

    /// Value of a key; `null` is the same as no key.
    pub(crate) fn take(&mut self, name: &str) -> Option<Node> {
        let slot = self
            .entries
            .iter_mut()
            .find(|e| e.as_ref().is_some_and(|(key, _)| key.value == name))?;
        slot.take().map(|(_, node)| node).filter(|n| !n.is_null())
    }

    /// The field is present and not null: whether it is valid, parsing will tell.
    pub(crate) fn written(&self, name: &str) -> bool {
        self.entries
            .iter()
            .flatten()
            .any(|(key, node)| key.value == name && !node.is_null())
    }

    pub(crate) fn rest(self) -> impl Iterator<Item = (Spanned<String>, Node)> {
        self.entries.into_iter().flatten()
    }

    pub(crate) fn finish(self, issues: &mut Issues) {
        for (key, _) in self.rest() {
            issues.unknown(&key);
        }
    }

    /// Text field: `convert` rejects an invalid value.
    pub(crate) fn text<T>(
        &mut self,
        name: &str,
        issues: &mut Issues,
        convert: impl FnOnce(&str) -> Option<T>,
    ) -> Option<Spanned<T>> {
        let node = self.take(name)?;
        scalar(node, name, issues, convert)
    }

    /// Required text field.
    pub(crate) fn required<T>(
        &mut self,
        name: &str,
        issues: &mut Issues,
        convert: impl FnOnce(&str) -> Option<T>,
    ) -> Option<Spanned<T>> {
        match self.take(name) {
            Some(node) => scalar(node, name, issues, convert),
            None => {
                issues.invalid(
                    self.at,
                    Message::FieldMissing {
                        field: name.to_owned(),
                    },
                );
                None
            }
        }
    }

    pub(crate) fn list(&mut self, name: &str, issues: &mut Issues) -> Option<Spanned<Vec<Node>>> {
        let node = self.take(name)?;
        match node.value {
            NodeValue::List(items) => Some(Spanned {
                value: items,
                at: node.at,
            }),
            _ => {
                issues.invalid(
                    node.at,
                    Message::FieldNotList {
                        field: name.to_owned(),
                    },
                );
                None
            }
        }
    }

    pub(crate) fn plugin(&mut self, name: &str, issues: &mut Issues) -> Option<Spanned<PluginRef>> {
        let node = self.take(name)?;
        plugin_ref(node, name, issues)
    }
}

pub(crate) fn scalar<T>(
    node: Node,
    name: &str,
    issues: &mut Issues,
    convert: impl FnOnce(&str) -> Option<T>,
) -> Option<Spanned<T>> {
    let converted = match &node.value {
        NodeValue::Scalar { text, .. } => convert(text),
        _ => None,
    };
    if converted.is_none() {
        issues.invalid(
            node.at,
            Message::FieldInvalid {
                field: name.to_owned(),
            },
        );
    }
    converted.map(|value| Spanned { value, at: node.at })
}

pub(crate) fn text(value: &str) -> Option<String> {
    Some(value.to_owned())
}

fn plugin_ref(node: Node, name: &str, issues: &mut Issues) -> Option<Spanned<PluginRef>> {
    let at = node.at;
    if matches!(node.value, NodeValue::Map(_)) {
        let mut fields = Fields::of(node, name, issues)?;
        let target = fields.required("use", issues, PluginTarget::parse);
        let params = fields.take("params");
        fields.finish(issues);
        return Some(Spanned {
            value: PluginRef {
                target: target?.value,
                params,
            },
            at,
        });
    }
    let target = scalar(node, name, issues, PluginTarget::parse)?;
    Some(Spanned {
        value: PluginRef {
            target: target.value,
            params: None,
        },
        at,
    })
}

/// Root of a description or instance file: a map, otherwise the reason.
pub(crate) fn element_root(bytes: &[u8], issues: &mut Issues) -> Option<Fields> {
    let root = match crate::tree::parse_tree(bytes) {
        Ok(root) => root,
        Err(issue) => {
            issues.push(issue);
            return None;
        }
    };
    match root {
        Some(Node {
            value: NodeValue::Map(entries),
            at,
        }) => Some(Fields::new(entries, at)),
        Some(Node {
            value: NodeValue::List(_),
            at,
        }) => {
            issues.push(Issue {
                code: IssueCode::MultipleElements,
                at,
                message: Message::RootList {},
            });
            None
        }
        other => {
            let at = other.map_or(Position::START, |n| n.at);
            issues.invalid(at, Message::RootNotMap {});
            None
        }
    }
}
