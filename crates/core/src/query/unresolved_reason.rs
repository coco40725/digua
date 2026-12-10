use serde::{Deserialize, Serialize};

/// 目標字串為什麼沒對到：`ViewData` 裡沒有，或對到好幾個 symbol。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum UnresolvedReason {
    Missing,
    Ambiguous,
}
