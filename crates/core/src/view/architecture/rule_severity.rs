use serde::{Deserialize, Serialize};

/// 設定檔裡一條規則的嚴重度：擋下來、只警告、關掉。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RuleSeverity {
    Error,
    Warn,
    Off,
}
