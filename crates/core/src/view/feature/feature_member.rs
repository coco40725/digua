use serde::{Deserialize, Serialize};

/// 子圖上的一個節點：往上、往下離最近的起點幾跳（起點兩個都是 0），以及走得到它的起點節點。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct FeatureMember {
    pub node: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub up: Option<usize>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub down: Option<usize>,
    pub seeds: Vec<String>,
}
