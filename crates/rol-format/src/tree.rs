//! Tree of values with positions on top of `saphyr-parser` events.

use std::collections::HashSet;

use saphyr_parser::{Event, Parser, ScalarStyle, Span};

use crate::message::Message;
use crate::types::{Issue, IssueCode, Node, NodeValue, Position, Spanned};

/// File size limit.
pub const MAX_BYTES: usize = 64 * 1024 * 1024;
/// YAML nesting limit.
pub const MAX_DEPTH: usize = 64;

enum Frame {
    List(Vec<Node>, Position),
    Map {
        entries: Vec<(Spanned<String>, Node)>,
        seen: HashSet<String>,
        key: Option<Spanned<String>>,
        at: Position,
    },
}

fn issue(code: IssueCode, at: Position, message: Message) -> Issue {
    Issue { code, at, message }
}

fn unreadable(at: Position, message: Message) -> Issue {
    issue(IssueCode::FileUnreadable, at, message)
}

fn position(line: usize, column: usize) -> Position {
    Position {
        line: u32::try_from(line.max(1)).unwrap_or(u32::MAX),
        column: u32::try_from(column + 1).unwrap_or(u32::MAX),
    }
}

fn start(span: Span) -> Position {
    position(span.start.line(), span.start.col())
}

/// Parses one YAML document. `Ok(None)` means the document is empty.
pub fn parse_tree(bytes: &[u8]) -> Result<Option<Node>, Issue> {
    if bytes.len() > MAX_BYTES {
        let limit = (MAX_BYTES / (1024 * 1024)).to_string();
        return Err(unreadable(Position::START, Message::FileTooLarge { limit }));
    }
    let text = std::str::from_utf8(bytes).map_err(|error| {
        let valid = &bytes[..error.valid_up_to()];
        let line = valid.iter().filter(|b| **b == b'\n').count() + 1;
        let tail = valid.rsplit(|b| *b == b'\n').next().unwrap_or_default();
        let column = String::from_utf8_lossy(tail).chars().count();
        unreadable(position(line, column), Message::FileNotUtf8 {})
    })?;
    let text = text.strip_prefix('\u{feff}').unwrap_or(text);

    let mut stack: Vec<Frame> = Vec::new();
    let mut root: Option<Node> = None;
    let mut documents = 0;

    for next in Parser::new_from_str(text) {
        let (event, span) = next.map_err(|error| {
            let marker = error.marker();
            unreadable(
                position(marker.line(), marker.col()),
                Message::YamlInvalid {
                    detail: error.info().to_string(),
                },
            )
        })?;
        let at = start(span);
        let node = match event {
            Event::DocumentStart(_) => {
                documents += 1;
                if documents > 1 {
                    return Err(issue(
                        IssueCode::MultipleElements,
                        at,
                        Message::YamlManyDocuments {},
                    ));
                }
                continue;
            }
            Event::Alias(_) => return Err(unreadable(at, Message::YamlAlias {})),
            Event::Scalar(text, style, anchor, tag) => {
                forbid(anchor, tag.is_some(), at)?;
                Node {
                    value: NodeValue::Scalar {
                        text: text.into_owned(),
                        quoted: style != ScalarStyle::Plain,
                    },
                    at,
                }
            }
            Event::SequenceStart(anchor, tag) => {
                forbid(anchor, tag.is_some(), at)?;
                push(&mut stack, Frame::List(Vec::new(), at), at)?;
                continue;
            }
            Event::MappingStart(anchor, tag) => {
                forbid(anchor, tag.is_some(), at)?;
                let frame = Frame::Map {
                    entries: Vec::new(),
                    seen: HashSet::new(),
                    key: None,
                    at,
                };
                push(&mut stack, frame, at)?;
                continue;
            }
            Event::SequenceEnd | Event::MappingEnd => match stack.pop() {
                Some(Frame::List(items, at)) => Node {
                    value: NodeValue::List(items),
                    at,
                },
                Some(Frame::Map { entries, at, .. }) => Node {
                    // For a block mapping the start event is at the first key.
                    value: NodeValue::Map(entries),
                    at,
                },
                None => {
                    let detail = String::new();
                    return Err(unreadable(at, Message::YamlInvalid { detail }));
                }
            },
            _ => continue,
        };
        match stack.last_mut() {
            None => root = Some(node),
            Some(Frame::List(items, _)) => items.push(node),
            Some(Frame::Map {
                entries, seen, key, ..
            }) => match key.take() {
                Some(key) => entries.push((key, node)),
                None => {
                    let NodeValue::Scalar { text, .. } = node.value else {
                        return Err(unreadable(node.at, Message::YamlKeyNotScalar {}));
                    };
                    if !seen.insert(text.clone()) {
                        return Err(unreadable(node.at, Message::YamlKeyRepeated { key: text }));
                    }
                    *key = Some(Spanned {
                        value: text,
                        at: node.at,
                    });
                }
            },
        }
    }
    Ok(root)
}

fn forbid(anchor: usize, tagged: bool, at: Position) -> Result<(), Issue> {
    if anchor != 0 {
        return Err(unreadable(at, Message::YamlAnchor {}));
    }
    if tagged {
        return Err(unreadable(at, Message::YamlTag {}));
    }
    Ok(())
}

fn push(stack: &mut Vec<Frame>, frame: Frame, at: Position) -> Result<(), Issue> {
    if stack.len() >= MAX_DEPTH {
        let limit = MAX_DEPTH.to_string();
        return Err(unreadable(at, Message::YamlTooDeep { limit }));
    }
    stack.push(frame);
    Ok(())
}
