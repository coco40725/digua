use serde::{Deserialize, Serialize};

/// 一條邊或斷點出現在哪個檔案的哪一行。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Evidence {
    pub path: String,
    pub line: u32,
}
