use serde::Serialize;

use crate::compare::ChangeKind;
use crate::impact::NodeLayer;
use crate::schema::{Entrypoint, SourceLocation, SymbolKind};

/// 影響圖上的一個節點：一個 symbol 或一張資料表；改動過的帶 `change`。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct GraphNode {
    pub id: String,
    pub name: String,
    pub layer: NodeLayer,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub kind: Option<SymbolKind>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub location: Option<SourceLocation>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub entrypoint: Option<Entrypoint>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub change: Option<ChangeKind>,
}
