use serde::{Deserialize, Serialize};

use crate::schema::{Edge, ExtractorIdentity, ProjectEntry, Symbol, UnresolvedReference};

/// extractor 對某一個版本輸出的完整快照。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Snapshot {
    pub schema_version: u32,
    pub revision: String,
    pub extractor: ExtractorIdentity,
    pub projects: Vec<ProjectEntry>,
    pub symbols: Vec<Symbol>,
    pub edges: Vec<Edge>,
    pub unresolved: Vec<UnresolvedReference>,
}
