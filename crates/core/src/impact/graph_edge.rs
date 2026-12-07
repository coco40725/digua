use serde::Serialize;

use crate::impact::GraphEdgeKind;

/// 影響圖上的一條邊。
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize)]
pub struct GraphEdge {
    pub from: String,
    pub to: String,
    pub kind: GraphEdgeKind,
}
