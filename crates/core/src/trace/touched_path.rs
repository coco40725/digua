use serde::Serialize;

use crate::trace::{GraphEdge, TouchedPathKind};

/// 一條被改動碰到的路徑；刪掉的 method 從 base 的路線找到，這時另外帶後端段的邊。
/// 後端太長、呼叫樹沒走完時 `truncated` 為 true。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct TouchedPath {
    pub kind: TouchedPathKind,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub page_id: Option<String>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub entry_ids: Vec<String>,
    pub route: String,
    pub change_ids: Vec<String>,
    pub frontend_edges: Vec<GraphEdge>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub backend_edges: Vec<GraphEdge>,
    pub from_base: bool,
    pub truncated: bool,
}
