use serde::{Deserialize, Serialize};

/// 邊的種類：呼叫、介面方法到實作、基底方法到覆寫。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum EdgeKind {
    Calls,
    Implements,
    Overrides,
}
