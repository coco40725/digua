use serde::{Deserialize, Serialize};

/// 一條邊或斷點出現在哪個檔案的哪一行；`touch_lines` 是改到就算碰到這條邊的行。
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub struct Evidence {
    pub path: String,
    pub line: u32,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub touch_lines: Vec<u32>,
}
