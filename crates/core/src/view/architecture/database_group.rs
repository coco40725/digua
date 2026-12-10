use serde::{Deserialize, Serialize};

use crate::view::architecture::DatabaseTable;

/// 系統架構上同一種資料庫的資料表；`kind` 查不到時是 `unknown`。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DatabaseGroup {
    pub kind: String,
    pub tables: Vec<DatabaseTable>,
}
