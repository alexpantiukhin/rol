//! Parsing of .rol files through the public contract of the crate.

use rol_format::{
    Issue, IssueCode, Kind, NodeValue, Position, parse_description, parse_instance, parse_project,
};

const ID: &str = "00000000-0000-4000-8000-000000000001";
const OTHER: &str = "00000000-0000-4000-8000-000000000002";

fn at(line: u32, column: u32) -> Position {
    Position { line, column }
}

fn codes(issues: &[Issue]) -> Vec<IssueCode> {
    issues.iter().map(|i| i.code).collect()
}

#[test]
// The description is non-Latin on purpose: non-ASCII text goes through parsing unchanged.
fn parse_valid_description_yields_fields_with_positions() {
    let text = format!(
        "id: {ID}\nname: service\ndescription: Что это\nown: true\nattributes:\n  - {{ name: port, type: std@1.0/integer }}\nview: std@1.0/card\n"
    );

    let parsed = parse_description(Kind::Object, text.as_bytes());

    assert_eq!(parsed.issues, []);
    let description = parsed.value.expect("the description is read");
    assert_eq!(description.id.value.as_str(), ID);
    assert_eq!(description.id.at, at(1, 5));
    assert_eq!(description.name.value, "service");
    assert_eq!(description.name.at, at(2, 7));
    assert_eq!(
        description.description.map(|d| d.value),
        Some("Что это".to_owned())
    );
    assert_eq!(description.own.map(|o| o.value), Some(true));
    assert_eq!(description.attributes.len(), 1);
    let attribute = &description.attributes[0];
    assert_eq!(attribute.name.value, "port");
    assert_eq!(attribute.name.at, at(6, 13));
    let type_ref = attribute.r#type.as_ref().expect("attribute type");
    assert_eq!(type_ref.value.to_string(), "std@1.0/integer");
    assert_eq!(
        description.view.map(|v| v.value.to_string()),
        Some("std@1.0/card".to_owned())
    );

    let text = format!(
        "id: {OTHER}\nname: api\ntype: base@1.5/{ID}\nbase@1.5:\n  port: 8080\n  note: \"null\"\n  empty:\n"
    );

    let parsed = parse_instance(text.as_bytes());

    assert_eq!(parsed.issues, []);
    let instance = parsed.value.expect("the instance is read");
    assert_eq!(instance.id.value.as_str(), OTHER);
    assert_eq!(instance.name.value, "api");
    let type_ref = instance.r#type.expect("type");
    assert_eq!(type_ref.value.to_string(), format!("base@1.5/{ID}"));
    assert_eq!(type_ref.at, at(3, 7));
    assert_eq!(instance.groups.len(), 1);
    assert_eq!(instance.groups[0].name.value, "base@1.5");
    let values = &instance.groups[0].values;
    assert_eq!(values.len(), 3);
    assert_eq!(values[0].0.value, "port");
    let port = values[0].1.as_ref().expect("the port value");
    assert_eq!(port.at, at(5, 9));
    assert_eq!(
        port.value,
        NodeValue::Scalar {
            text: "8080".to_owned(),
            quoted: false
        }
    );
    let note = values[1]
        .1
        .as_ref()
        .expect("the quoted text null is a value");
    assert_eq!(
        note.value,
        NodeValue::Scalar {
            text: "null".to_owned(),
            quoted: true
        }
    );
    assert!(
        values[2].1.is_none(),
        "an empty place after the colon means no value"
    );
}

#[test]
fn parse_forbidden_yaml_feature_reports_unreadable() {
    let deep = format!(
        "id: {ID}\nname: a\nx: {}{}\n",
        "[".repeat(70),
        "]".repeat(70)
    );
    // Filled by a single allocation: element by element is too slow in a debug build.
    let head = format!("id: {ID}\nname: a\n# ");
    let mut oversized = vec![b'x'; 64 * 1024 * 1024 + 1];
    oversized[..head.len()].copy_from_slice(head.as_bytes());
    let cases: Vec<(&str, Vec<u8>, IssueCode, Option<u32>)> = vec![
        (
            "anchor",
            format!("id: {ID}\nname: &n a\n").into_bytes(),
            IssueCode::FileUnreadable,
            Some(2),
        ),
        (
            "alias",
            format!("id: {ID}\nname: *n\n").into_bytes(),
            IssueCode::FileUnreadable,
            Some(2),
        ),
        (
            "tag",
            format!("id: {ID}\nname: !!str a\n").into_bytes(),
            IssueCode::FileUnreadable,
            Some(2),
        ),
        (
            "repeated key",
            format!("id: {ID}\nname: a\nname: b\n").into_bytes(),
            IssueCode::FileUnreadable,
            Some(3),
        ),
        (
            "not UTF-8",
            b"name: \xff\xfe\n".to_vec(),
            IssueCode::FileUnreadable,
            Some(1),
        ),
        (
            "not YAML",
            b"name: [a\n".to_vec(),
            IssueCode::FileUnreadable,
            None,
        ),
        (
            "depth",
            deep.into_bytes(),
            IssueCode::FileUnreadable,
            Some(3),
        ),
        ("size", oversized, IssueCode::FileUnreadable, Some(1)),
        (
            "second document",
            format!("id: {ID}\nname: a\n---\nid: {OTHER}\nname: b\n").into_bytes(),
            IssueCode::MultipleElements,
            None,
        ),
        (
            "list at the root",
            format!("- id: {ID}\n- id: {OTHER}\n").into_bytes(),
            IssueCode::MultipleElements,
            Some(1),
        ),
    ];

    for (case, bytes, code, line) in cases {
        let parsed = parse_instance(&bytes);

        assert!(
            parsed.value.is_none(),
            "{case}: elements do not enter the model"
        );
        assert_eq!(codes(&parsed.issues), [code], "{case}");
        let place = parsed.issues[0].at;
        assert!(
            place.line >= 1 && place.column >= 1,
            "{case}: positions start at 1"
        );
        if let Some(line) = line {
            assert_eq!(place.line, line, "{case}");
        }
        assert!(!parsed.issues[0].message.is_empty(), "{case}");
    }
    assert_eq!(IssueCode::FileUnreadable.as_str(), "file-unreadable");
    assert_eq!(IssueCode::MultipleElements.as_str(), "multiple-elements");
}

#[test]
fn parse_invalid_required_field_keeps_rest() {
    let text = format!("id: not-a-guid\nname: a\ntype: {OTHER}\n");
    let parsed = parse_instance(text.as_bytes());
    assert!(
        parsed.value.is_none(),
        "a file without id does not enter the model"
    );
    assert_eq!(codes(&parsed.issues), [IssueCode::InvalidStructure]);
    assert_eq!(parsed.issues[0].at, at(1, 5));

    let text = format!("id: {ID}\ntype: {OTHER}\nown:\n  note: x\n");
    let parsed = parse_instance(text.as_bytes());
    assert_eq!(codes(&parsed.issues), [IssueCode::InvalidStructure]);
    let instance = parsed.value.expect("a file without name is in the model");
    assert_eq!(instance.name.value, "");
    assert_eq!(
        instance.r#type.map(|t| t.value.to_string()),
        Some(OTHER.to_owned())
    );
    assert_eq!(instance.groups.len(), 1);

    let text = format!("id: {ID}\nname: a\ntype: [x]\nown:\n  note: x\n");
    let parsed = parse_instance(text.as_bytes());
    assert_eq!(codes(&parsed.issues), [IssueCode::InvalidStructure]);
    assert_eq!(parsed.issues[0].at.line, 3);
    let instance = parsed
        .value
        .expect("an instance with an invalid type is in the model");
    assert_eq!(instance.name.value, "a");
    assert!(instance.r#type.is_none());
    assert_eq!(instance.groups.len(), 1);

    let text = format!("id: {ID}\nname: [x]\ndescription: text\nextends: 5\nmystery: 1\n");
    let parsed = parse_description(Kind::Object, text.as_bytes());
    let description = parsed.value.expect("a description with id is read");
    assert_eq!(description.name.value, "");
    assert_eq!(
        description.description.map(|d| d.value),
        Some("text".to_owned())
    );
    assert!(description.extends.is_none());
    assert_eq!(
        codes(&parsed.issues),
        [
            IssueCode::InvalidStructure,
            IssueCode::InvalidStructure,
            IssueCode::UnknownKey
        ]
    );
}

#[test]
fn parse_previous_and_unknown_version_converts_or_rejects() {
    // The only known version is 1; a former entry without format is read as it.
    let parsed = parse_project(b"name: demo\nlibraries:\n  - { name: std, version: '1.0' }\n");
    assert_eq!(codes(&parsed.issues), [IssueCode::InvalidStructure]);
    let project = parsed.value.expect("read as version 1");
    assert_eq!(project.format, 1);
    assert_eq!(project.name.map(|n| n.value), Some("demo".to_owned()));
    assert_eq!(project.libraries.len(), 1);

    let parsed = parse_project(b"format: 1\nname: demo\n");
    assert_eq!(parsed.issues, []);
    assert_eq!(parsed.value.map(|p| p.format), Some(1));

    for version in ["2", "0"] {
        let parsed = parse_project(format!("format: {version}\nname: demo\n").as_bytes());

        assert!(parsed.value.is_none(), "format {version} is rejected");
        assert_eq!(
            codes(&parsed.issues),
            [IssueCode::FormatUnsupported],
            "format {version}"
        );
        assert_eq!(parsed.issues[0].at, at(1, 9));
    }
}

/// Name and version become part of the path of the copy `dependencies/name@version`.
#[test]
fn parse_library_name_or_version_leading_out_of_the_folder_is_dropped() {
    let parsed = parse_project(
        b"format: 1\nname: demo\nlibraries:\n  - { name: '../net', version: '1.0', registry: main }\n  - { name: web, version: '1/../..', registry: main }\n  - { name: std, version: '1.0' }\n",
    );

    assert!(!parsed.issues.is_empty());
    let project = parsed.value.expect("the project is read");
    let names: Vec<_> = project
        .libraries
        .iter()
        .map(|l| l.name.value.as_str())
        .collect();
    assert_eq!(names, ["std"]);
}

#[test]
fn parse_bad_library_entry_is_dropped_whole() {
    let parsed = parse_project(
        b"format: 1\nname: demo\nlibraries:\n  - { name: net, version: '1.0' }\n  - { name: web, version: '1.0', registry: main, git: [] }\n  - { name: std, version: '1.0' }\n",
    );

    assert_eq!(
        codes(&parsed.issues),
        [IssueCode::InvalidStructure, IssueCode::InvalidStructure]
    );
    let project = parsed.value.expect("the project is read");
    let names: Vec<_> = project
        .libraries
        .iter()
        .map(|l| l.name.value.as_str())
        .collect();
    assert_eq!(names, ["std"]);
}
