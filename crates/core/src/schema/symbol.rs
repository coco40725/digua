use serde::{Deserialize, Serialize};

use crate::schema::{Entrypoint, SourceLocation, SymbolDoc, SymbolKind};

/// 一個 method、函式、元件、resolver 或 GraphQL 文件，`id` 跨版本穩定。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Symbol {
    pub id: String,
    pub kind: SymbolKind,
    pub name: String,
    pub location: SourceLocation,
    pub body_hash: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub entrypoint: Option<Entrypoint>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub doc: Option<SymbolDoc>,
}
