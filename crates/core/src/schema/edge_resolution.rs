use serde::{Deserialize, Serialize};

/// 這條邊怎麼來的：直接呼叫，或把方法當參數傳。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum EdgeResolution {
    Exact,
    Delegate,
}
