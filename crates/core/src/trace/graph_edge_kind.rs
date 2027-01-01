use serde::{Deserialize, Serialize};

/// 影響圖上一條邊的種類：程式之間的關係、程式對資料表或 `DbSet` 的讀寫、`DbSet` 對應到資料表；
/// `Runs` 是介面呼叫實際執行的實作。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum GraphEdgeKind {
    Calls,
    References,
    Implements,
    Overrides,
    Renders,
    Requests,
    Reads,
    Writes,
    Maps,
    Runs,
}
