use serde::Serialize;

/// 影響圖上一條邊的種類：程式之間的關係，或程式對資料表的讀寫。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum GraphEdgeKind {
    Calls,
    Implements,
    Overrides,
    Renders,
    Requests,
    Reads,
    Writes,
}
