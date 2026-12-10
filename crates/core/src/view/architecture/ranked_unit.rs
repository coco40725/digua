use serde::{Deserialize, Serialize};

/// 一層裡的一個單元：在自己的分區裡建議由上往下排第幾列（被用到的在下面）、在這層的第幾個循環裡，
/// 以及這層有沒有任何線碰到它（`isolated`）。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RankedUnit {
    pub id: String,
    pub rank: usize,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cycle: Option<usize>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub isolated: bool,
}
