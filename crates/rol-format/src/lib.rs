//! Чтение и разбор файлов `.rol`: текст на входе, структуры с местами на выходе.
//!
//! Крейт не читает диск, не знает ссылок между файлами и правил модели.
//! Ошибка одного поля не отменяет остальные: причины попадают в `issues`.

mod description;
mod fields;
mod instance;
mod project;
mod tree;
mod types;

pub use description::{AttributeDecl, Description, SettingDecl, SizeDecl, parse_description};
pub use instance::{Instance, LineDecl, Placement, RelationEntry, ValueGroup, parse_instance};
pub use project::{
    FailOn, LibraryDecl, LibrarySource, LimitDecl, LockEntry, LockFile, ProjectFile, parse_lock,
    parse_project,
};
pub use tree::{MAX_BYTES, MAX_DEPTH, parse_tree};
pub use types::{
    Id, Issue, IssueCode, Kind, Node, NodeValue, Parsed, PluginRef, PluginTarget, Position,
    Spanned, TypeRef, VariantRef, is_attribute_name, is_library_name, is_version,
};
