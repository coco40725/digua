use serde::{Deserialize, Serialize};

use crate::trace::sql::SqlOperation;

/// 一個 symbol 送出的一段 SQL 對一張表碰到的欄位。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ColumnAccess {
    pub from: String,
    pub table: String,
    pub operation: SqlOperation,
    pub columns: Vec<String>,
    pub sql: String,
}
