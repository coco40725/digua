use serde::{Deserialize, Serialize};

/// 系統地圖上一條連線的種類；實作與覆寫是執行時才派送過去，不是程式碼依賴。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum SystemUseKind {
    Calls,
    References,
    Implements,
    Overrides,
    Requests,
    Reads,
    Writes,
    Maps,
}
