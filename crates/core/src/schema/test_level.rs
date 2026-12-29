use serde::{Deserialize, Serialize};

/// 測試的種類，照程式碼實際碰到什麼判斷；判斷不出來是 `Unknown`。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TestLevel {
    Unit,
    Integration,
    E2e,
    Unknown,
}
