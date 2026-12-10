use serde::Serialize;

use crate::query::SymbolMatch;
use crate::trace::EntrypointPath;
use crate::trace::sql::SqlOperation;

/// 讀寫一張表的 symbol、做了哪些操作、經過哪個 DbSet（手寫 SQL 是 None），以及它往上到的入口。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct TableUser {
    pub symbol: SymbolMatch,
    pub operations: Vec<SqlOperation>,
    pub via: Option<String>,
    pub entrypoints: Vec<EntrypointPath>,
}
