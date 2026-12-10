use crate::trace::sql::SqlOperation;

/// 一段 SQL 對一張表碰到的欄位；寫入的那張表只列寫到的欄位，`*` 代表全部欄位。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ColumnUsage {
    pub table: String,
    pub operation: SqlOperation,
    pub columns: Vec<String>,
}
