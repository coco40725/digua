use crate::view::ViewEdgeKind;

/// 從一個節點沿著一條邊走一步：走到哪個節點、邊的種類。
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct WalkStep {
    pub next: String,
    pub kind: ViewEdgeKind,
}
