use serde::{Deserialize, Serialize};

/// 一個目標字串在 `digua focus` 裡的用途：起點、直接列出的卡、要展開的成員、要選取的東西。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FocusRole {
    Seed,
    Show,
    Expand,
    Select,
}
