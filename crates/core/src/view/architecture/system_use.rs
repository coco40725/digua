use serde::Serialize;

use crate::view::architecture::SystemUseKind;

/// 一張卡用到的東西：`target` 是 `class:`、`table:` 或 `external:` 開頭；兩邊的方法名稱有就帶上。
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize)]
pub struct SystemUse {
    pub target: String,
    pub kind: SystemUseKind,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub member: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub target_member: Option<String>,
}
