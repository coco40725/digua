use serde::{Deserialize, Serialize};

use crate::schema::BoundaryCheck;

/// 設定檔裡的一條邊界規則：名稱、說明，和它檢查到的 import。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BoundaryRule {
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comment: Option<String>,
    #[serde(default)]
    pub checks: Vec<BoundaryCheck>,
}
