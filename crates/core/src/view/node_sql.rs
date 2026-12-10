use serde::{Deserialize, Serialize};

/// 一個節點送出的一段 SQL；EF Core 的存取帶經過的 `DbSet`。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct NodeSql {
    pub sql: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub via: Option<String>,
}
