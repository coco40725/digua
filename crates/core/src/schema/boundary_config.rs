use serde::{Deserialize, Serialize};

use crate::schema::{BoundaryConfigStatus, BoundaryRule};

/// 被分析的 repo 裡的一份邊界規則設定檔：工具、路徑、讀得出來沒有、讀到的規則和略過的規則名稱。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BoundaryConfig {
    pub tool: String,
    pub path: String,
    pub status: BoundaryConfigStatus,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
    #[serde(default)]
    pub rules: Vec<BoundaryRule>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub skipped_rules: Vec<String>,
}
