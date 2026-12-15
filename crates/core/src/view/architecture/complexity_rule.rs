use serde::{Deserialize, Serialize};

use crate::view::architecture::{ComplexityMetric, RuleSeverity, SystemRegion};

/// 專案 lint 設定裡的一條複雜度規則：哪一區、哪個工具和設定檔、規則名稱、量什麼、嚴重度、門檻。
/// `files` 是只套用在哪些路徑（空的是整份設定都套用），`default_threshold` 表示設定沒寫門檻、用的是工具預設。
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub struct ComplexityRule {
    pub region: SystemRegion,
    pub tool: String,
    pub config: String,
    pub rule: String,
    pub metric: ComplexityMetric,
    pub severity: RuleSeverity,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub threshold: Option<u32>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub default_threshold: bool,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub files: Vec<String>,
}
