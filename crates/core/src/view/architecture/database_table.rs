use serde::{Deserialize, Serialize};

use crate::trace::sql::SqlOperation;

/// 系統架構上的一張表，以及整個程式碼對它做的操作（這次 MR 碰到的加上 `column_access`）。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DatabaseTable {
    pub name: String,
    pub operations: Vec<SqlOperation>,
}
