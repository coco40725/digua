use serde::{Deserialize, Serialize};

/// 一條邊界規則檢查到的一個 import：從哪個檔案到哪個檔案（repo 相對路徑），`violation` 表示違反這條規則。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BoundaryCheck {
    pub from: String,
    pub to: String,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub violation: bool,
}
