use serde::Serialize;

use crate::trace::sql::SqlOperation;

/// 一段 SQL 碰到的一張表；`heuristic` 表示是解析失敗後用關鍵字猜的。
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize)]
pub struct TableAccess {
    pub table: String,
    pub operation: SqlOperation,
    pub heuristic: bool,
}
