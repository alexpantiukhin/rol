//! Description file from `objects/`, `relations/`, `layers/`.

use crate::fields::{Fields, Issues, element_root, text};
use crate::types::{Id, Kind, Node, Parsed, PluginRef, Spanned, TypeRef};

#[derive(Debug, Clone, PartialEq)]
pub struct AttributeDecl {
    pub name: Spanned<String>,
    pub description: Option<Spanned<String>>,
    pub r#type: Option<Spanned<PluginRef>>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct SettingDecl {
    pub name: Spanned<String>,
    pub r#type: Option<Spanned<PluginRef>>,
    pub default: Option<Node>,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct SizeDecl {
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Description {
    pub id: Spanned<Id>,
    /// Empty text when the name is absent or invalid.
    pub name: Spanned<String>,
    pub description: Option<Spanned<String>>,
    pub extends: Option<Spanned<TypeRef>>,
    pub attributes: Vec<AttributeDecl>,
    pub own: Option<Spanned<bool>>,
    pub view: Option<Spanned<PluginRef>>,
    pub layout: Option<Spanned<PluginRef>>,
    pub route: Option<Spanned<PluginRef>>,
    pub size: Option<Spanned<SizeDecl>>,
    pub view_settings: Vec<SettingDecl>,
}

pub fn parse_description(kind: Kind, bytes: &[u8]) -> Parsed<Description> {
    let mut issues = Issues::default();
    let value = element_root(bytes, &mut issues).and_then(|f| read(kind, f, &mut issues));
    issues.finish(value)
}

fn read(kind: Kind, mut fields: Fields, issues: &mut Issues) -> Option<Description> {
    let at = fields.at();
    let id = fields.required("id", issues, Id::parse);
    let name = fields.required("name", issues, text);
    let description = fields.text("description", issues, text);
    let extends = fields.text("extends", issues, TypeRef::parse);
    let attributes = attributes(&mut fields, issues);
    let own = fields.text("own", issues, |t| match t {
        "true" => Some(true),
        "false" => Some(false),
        _ => None,
    });
    let object = kind == Kind::Object;
    let view = if kind == Kind::Layer {
        None
    } else {
        fields.plugin("view", issues)
    };
    let size = if object {
        size(&mut fields, issues)
    } else {
        None
    };
    let view_settings = if object {
        settings(&mut fields, issues)
    } else {
        Vec::new()
    };
    let layout = if kind == Kind::Relation {
        None
    } else {
        fields.plugin("layout", issues)
    };
    let route = if kind == Kind::Relation {
        fields.plugin("route", issues)
    } else {
        None
    };
    fields.finish(issues);
    Some(Description {
        id: id?,
        name: name.unwrap_or(Spanned {
            value: String::new(),
            at,
        }),
        description,
        extends,
        attributes,
        own,
        view,
        layout,
        route,
        size,
        view_settings,
    })
}

fn attributes(fields: &mut Fields, issues: &mut Issues) -> Vec<AttributeDecl> {
    let Some(list) = fields.list("attributes", issues) else {
        return Vec::new();
    };
    list.value
        .into_iter()
        .filter_map(|node| {
            let mut item = Fields::of(node, "attributes", issues)?;
            // An invalid name is reported by the model check: `attribute-name-invalid`.
            let name = item.required("name", issues, text);
            let description = item.text("description", issues, text);
            let r#type = item.plugin("type", issues);
            item.finish(issues);
            Some(AttributeDecl {
                name: name?,
                description,
                r#type,
            })
        })
        .collect()
}

fn settings(fields: &mut Fields, issues: &mut Issues) -> Vec<SettingDecl> {
    let Some(list) = fields.list("viewSettings", issues) else {
        return Vec::new();
    };
    list.value
        .into_iter()
        .filter_map(|node| {
            let mut item = Fields::of(node, "viewSettings", issues)?;
            let name = item.required("name", issues, text);
            let r#type = item.plugin("type", issues);
            let default = item.take("default");
            item.finish(issues);
            Some(SettingDecl {
                name: name?,
                r#type,
                default,
            })
        })
        .collect()
}

fn size(fields: &mut Fields, issues: &mut Issues) -> Option<Spanned<SizeDecl>> {
    let node = fields.take("size")?;
    let at = node.at;
    let mut item = Fields::of(node, "size", issues)?;
    let positive = |t: &str| t.parse::<f64>().ok().filter(|n| n.is_finite() && *n > 0.0);
    let width = item.required("width", issues, positive);
    let height = item.required("height", issues, positive);
    item.finish(issues);
    Some(Spanned {
        value: SizeDecl {
            width: width?.value,
            height: height?.value,
        },
        at,
    })
}
