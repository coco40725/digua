use serde::{Deserialize, Serialize};

use crate::schema::{EdgeKind, EdgeResolution, Evidence};

/// 兩個 symbol 之間的一條邊。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Edge {
    pub from: String,
    pub to: String,
    pub kind: EdgeKind,
    pub resolution: EdgeResolution,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub evidence: Option<Evidence>,
}
