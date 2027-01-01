use crate::trace::GraphEdge;

/// 後端路徑的一步；`is_followed` 是 `false` 時只畫這條線，不從另一端繼續往下走。
pub struct BackendStep {
    pub edge: GraphEdge,
    pub is_followed: bool,
}
