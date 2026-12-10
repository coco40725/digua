use serde::{Deserialize, Serialize};

/// 一層裡的一個單元：在自己的分區裡建議由上往下排第幾列（被用到的在下面）、在這層的第幾個循環裡、
/// 這層有沒有線把它連到同一層的其他單元（`isolated`），以及在相依矩陣裡排第幾個（`order`，上層在前）。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RankedUnit {
    pub id: String,
    pub rank: usize,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cycle: Option<usize>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub isolated: bool,
    #[serde(default)]
    pub order: usize,
}
