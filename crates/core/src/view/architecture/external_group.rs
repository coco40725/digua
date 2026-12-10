use serde::{Deserialize, Serialize};

use crate::schema::ExternalCallKind;
use crate::view::architecture::ExternalGroupKind;

/// 相依地圖底部的一個外部群組：`members` 是裡面的資料表、服務名稱，或併進「其他」的群組名稱；`count` 是全部的引用數。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ExternalGroup {
    pub id: String,
    pub kind: ExternalGroupKind,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub service_kind: Option<ExternalCallKind>,
    pub members: Vec<String>,
    pub count: usize,
}
