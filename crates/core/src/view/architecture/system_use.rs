use serde::{Deserialize, Serialize};

use crate::schema::Evidence;
use crate::view::architecture::SystemUseKind;

/// 一張卡用到的東西：`target` 是 `class:`、`table:` 或 `external:` 開頭；兩邊的方法名稱有就帶上；
/// `registration` 是實際執行（`runs`）由哪一行 DI 註冊決定。
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub struct SystemUse {
    pub target: String,
    pub kind: SystemUseKind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub member: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub target_member: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub registration: Option<Evidence>,
}
