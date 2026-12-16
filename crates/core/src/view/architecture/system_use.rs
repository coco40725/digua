use serde::{Deserialize, Serialize};

use crate::schema::Evidence;
use crate::view::architecture::SystemUseKind;

/// 一張卡用到的東西：`target` 是 `class:`、`table:` 或 `external:` 開頭；`registration` 是 `runs` 的 DI 註冊；
/// `structural` 是物件字面值照介面型別填進去的實作，不是 class 宣告的實作。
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
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub structural: bool,
}
