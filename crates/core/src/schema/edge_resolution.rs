use serde::{Deserialize, Serialize};

/// 這條邊怎麼來的：直接呼叫或 class 宣告的實作、把方法當參數傳，
/// 或物件字面值照介面型別填進去的實作（`Structural`）。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum EdgeResolution {
    Exact,
    Delegate,
    Structural,
}
