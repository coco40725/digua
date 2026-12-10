use serde::{Deserialize, Serialize};

/// 從起點走的方向：往上到入口，或往下到資料表和外部服務。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum FeatureDirection {
    Up,
    Down,
}
