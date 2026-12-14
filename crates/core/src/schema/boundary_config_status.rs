use serde::{Deserialize, Serialize};

/// 邊界規則設定檔讀得出來沒有。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum BoundaryConfigStatus {
    Read,
    Unreadable,
}
