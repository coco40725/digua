use serde::{Deserialize, Serialize};

/// 路線的終點：一張表或一個外部服務，以及有沒有寫入。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RouteEnd {
    pub target: String,
    pub name: String,
    pub writes: bool,
    pub is_table: bool,
}
