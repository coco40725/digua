use serde::{Deserialize, Serialize};

use crate::schema::Evidence;

/// 一個 symbol 送出的一段 SQL、送去哪個連線的線索；EF Core 的存取記經過哪個 `DbSet`，手寫 SQL 記認得出的資料庫種類，和哪個類別建物件時傳進來的。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DbAccess {
    pub from: String,
    pub sql: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub connection_hint: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub evidence: Option<Evidence>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub via: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub database: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub held_by: Vec<String>,
}
