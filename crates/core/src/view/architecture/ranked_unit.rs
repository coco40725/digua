use serde::{Deserialize, Serialize};

/// 一層裡的一個單元：建議由上往下排第幾列（被用到的在下面），在這層的第幾個循環裡。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RankedUnit {
    pub id: String,
    pub rank: usize,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cycle: Option<usize>,
}
