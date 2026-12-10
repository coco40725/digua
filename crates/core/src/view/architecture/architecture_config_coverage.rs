use serde::{Deserialize, Serialize};

/// 架構設定檔用得怎樣：檔案位置、讀不懂時的原因、宣告了卻對不到任何單元的分層名稱。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ArchitectureConfigCoverage {
    pub path: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub unmatched_layers: Vec<String>,
}
