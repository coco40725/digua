use serde::{Deserialize, Serialize};

/// 路徑上一張有同區上下層的卡：上層卡、下層卡都照線在路徑上出現的順序。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CollapseCard {
    pub card: String,
    pub parents: Vec<String>,
    pub children: Vec<String>,
}
