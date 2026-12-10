use serde::{Deserialize, Serialize};

/// 焦點裡選取的一個東西：一張卡，或卡上的一個成員（`member` 是 `ViewData` 的節點 id）。
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub struct FocusPick {
    pub card: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub member: Option<String>,
}
