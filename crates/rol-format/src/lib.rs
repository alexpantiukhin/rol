//! Reading and parsing of `.rol` files: text in, structures with positions out.
//!
//! The crate does not read the disk and knows neither links between files nor model rules.
//! An error in one field does not cancel the others: the reasons go into `issues`.

mod description;
mod fields;
mod instance;
mod message;
mod project;
mod tree;
mod types;

pub use description::{AttributeDecl, Description, SettingDecl, SizeDecl, parse_description};
pub use instance::{Instance, LineDecl, Placement, RelationEntry, ValueGroup, parse_instance};
pub use message::{MESSAGES_EN, Message};
pub use project::{
    FailOn, LibraryDecl, LibrarySource, LimitDecl, LockEntry, LockFile, ProjectFile, parse_lock,
    parse_project,
};
pub use tree::{MAX_BYTES, MAX_DEPTH, parse_tree};
pub use types::{
    Id, Issue, IssueCode, Kind, Node, NodeValue, Parsed, PluginRef, PluginTarget, Position,
    Spanned, TypeRef, VariantRef, is_attribute_name, is_library_name, is_version,
};
