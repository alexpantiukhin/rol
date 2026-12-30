//! Дерево значений с местами поверх событий `saphyr-parser`.

use std::collections::HashSet;

use saphyr_parser::{Event, Parser, ScalarStyle, Span};

use crate::types::{Issue, IssueCode, Node, NodeValue, Position, Spanned};

/// Предел размера файла.
pub const MAX_BYTES: usize = 64 * 1024 * 1024;
/// Предел вложенности YAML.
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

fn issue(code: IssueCode, at: Position, message: impl Into<String>) -> Issue {
    Issue {
        code,
        at,
        message: message.into(),
    }
}

fn unreadable(at: Position, message: impl Into<String>) -> Issue {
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

/// Разбирает один документ YAML. `Ok(None)` — документ пуст.
pub fn parse_tree(bytes: &[u8]) -> Result<Option<Node>, Issue> {
    if bytes.len() > MAX_BYTES {
        return Err(unreadable(Position::START, "файл больше 64 МБ"));
    }
    let text = std::str::from_utf8(bytes).map_err(|error| {
        let valid = &bytes[..error.valid_up_to()];
        let line = valid.iter().filter(|b| **b == b'\n').count() + 1;
        let tail = valid.rsplit(|b| *b == b'\n').next().unwrap_or_default();
        let column = String::from_utf8_lossy(tail).chars().count();
        unreadable(position(line, column), "файл не в UTF-8")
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
                format!("это не YAML: {}", error.info()),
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
                        "в файле больше одного документа YAML",
                    ));
                }
                continue;
            }
            Event::Alias(_) => return Err(unreadable(at, "алиасы YAML запрещены")),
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
                    // У блочного отображения событие начала стоит на первом ключе.
                    value: NodeValue::Map(entries),
                    at,
                },
                None => return Err(unreadable(at, "это не YAML")),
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
                        return Err(unreadable(node.at, "ключ отображения — не скаляр"));
                    };
                    if !seen.insert(text.clone()) {
                        return Err(unreadable(node.at, format!("ключ «{text}» повторяется")));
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
        return Err(unreadable(at, "якоря YAML запрещены"));
    }
    if tagged {
        return Err(unreadable(at, "теги YAML запрещены"));
    }
    Ok(())
}

fn push(stack: &mut Vec<Frame>, frame: Frame, at: Position) -> Result<(), Issue> {
    if stack.len() >= MAX_DEPTH {
        return Err(unreadable(at, "вложенность YAML больше 64"));
    }
    stack.push(frame);
    Ok(())
}
