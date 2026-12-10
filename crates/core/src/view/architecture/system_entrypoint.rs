use serde::{Deserialize, Serialize};

use crate::schema::EntrypointKind;
use crate::view::architecture::SystemMemberRef;

/// 系統裡的一個入口；`id` 是 `<kind>:<label>`，`class` 與 `member` 指到系統地圖上的卡和方法；
/// 頁面另外列出路由 render 的每個元件。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SystemEntrypoint {
    pub id: String,
    pub kind: EntrypointKind,
    pub label: String,
    pub class: String,
    pub member: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub renders: Vec<SystemMemberRef>,
}
