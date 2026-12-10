use crate::view::ViewEdgeKind;

/// 從一個節點沿著一條邊走一步：走到哪個節點、經過哪條邊、邊的種類。
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct WalkStep {
    pub next: String,
    pub edge: String,
    pub kind: ViewEdgeKind,
}
