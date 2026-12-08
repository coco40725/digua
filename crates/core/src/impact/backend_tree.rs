use serde::Serialize;

use crate::impact::{GraphEdge, TableImpact};

/// 一個後端入口往下的呼叫樹，走到資料表為止；節點超過上限時 `truncated` 為 true。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct BackendTree {
    pub entry_id: String,
    pub edges: Vec<GraphEdge>,
    pub tables: Vec<TableImpact>,
    pub truncated: bool,
}
