use serde::{Deserialize, Serialize};

use crate::schema::BoundaryConfigStatus;

/// 讀到的一份邊界規則設定檔：讀得出來沒有、讀不出來的原因、哪些規則因為條件不只路徑而略過。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BoundaryConfigSummary {
    pub tool: String,
    pub path: String,
    pub status: BoundaryConfigStatus,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub skipped_rules: Vec<String>,
}
