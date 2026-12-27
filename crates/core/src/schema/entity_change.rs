use serde::{Deserialize, Serialize};

use crate::schema::Evidence;

/// 一個 symbol 建立或改了哪張表對應的物件；有沒有存進資料庫要看同一條路線有沒有存檔。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct EntityChange {
    pub from: String,
    pub table: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub evidence: Option<Evidence>,
}
