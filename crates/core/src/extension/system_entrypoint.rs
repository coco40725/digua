use serde::Serialize;

use crate::schema::EntrypointKind;

/// 系統裡的一個入口；`id` 是 `<kind>:<label>`，`class` 與 `member` 指到系統地圖上的卡和方法。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SystemEntrypoint {
    pub id: String,
    pub kind: EntrypointKind,
    pub label: String,
    pub class: String,
    pub member: String,
}
